"""One 26M model at a time. Resumable CPU run, no automatic network access."""
import argparse
import hashlib
import json
from pathlib import Path
import sys
import time
import torch
from torch import nn
from language import Model, corpus, HERE, KINDS, DIGEST, CONTEXT, loss, evaluate


def signature(steps):
    code=['language.py','large.py','graph.json','topology.js']
    raw=b''.join((HERE/f).read_bytes() for f in code)
    return hashlib.sha256(raw+f'{steps}:{DIGEST}:{torch.__version__}'.encode()).hexdigest()


def atomic(path,writer):
    tmp=path.with_suffix(path.suffix+'.tmp')
    writer(tmp)
    tmp.replace(path)


def run(data,folder,kind,seed,steps,stamp):
    _,train,val,test=data
    tag=f'{kind}-{seed}'
    path=folder/(tag+'.json')
    checkpoint=folder/(tag+'.pt')
    if path.exists():
        r=json.loads(path.read_text())
        if r['signature']!=stamp or not checkpoint.exists():
            raise ValueError('Use a clean output folder')
        return r
    torch.manual_seed(seed)
    windows=torch.randint(len(train)-CONTEXT,(steps,8,1),
                          generator=torch.Generator().manual_seed(seed+500))
    model=Model(kind,seed,large=True)
    opt=torch.optim.AdamW(model.parameters(),lr=.0003)
    start,elapsed=0,0.
    if checkpoint.exists():
        state=torch.load(checkpoint,map_location='cpu',weights_only=True)
        if state['signature']!=stamp or state['tag']!=tag:
            raise ValueError('Incompatible checkpoint. Use a clean folder.')
        start,elapsed=state['step'],state['seconds']
        model.load_state_dict(state['model'])
        opt.load_state_dict(state['optimizer'])
        del state
    params=sum(p.numel() for p in model.parameters())
    assert 25_000_000<=params<=30_000_000
    print(tag,params,'parameters. Starting at',start,flush=True)
    for i in range(start,steps):
        if (folder/'STOP').exists():
            return None
        begin=time.perf_counter()
        opt.zero_grad(set_to_none=True)
        cost=loss(model,train[windows[i]+torch.arange(CONTEXT+1)])
        cost.backward()
        nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True)
        opt.step()
        elapsed+=time.perf_counter()-begin
        if (i+1)%32==0 or i+1==steps or (folder/'STOP').exists():
            state=dict(signature=stamp,tag=tag,step=i+1,seconds=elapsed,
                       model=model.state_dict(),optimizer=opt.state_dict())
            atomic(checkpoint,lambda p:torch.save(state,p))
            print(tag,i+1,'/',steps,round(elapsed,2),'s',flush=True)
    # Verify an actual checkpoint round trip before reporting success.
    saved=torch.load(checkpoint,map_location='cpu',weights_only=True)
    assert saved['step']==steps and all(torch.equal(v,saved['model'][k])
                                        for k,v in model.state_dict().items())
    del saved
    report=dict(kind=kind,seed=seed,params=params,steps=steps,train_s=elapsed,
                signature=stamp,checkpoint_verified=True)
    if steps==384:
        report.update(validation_bpc=evaluate(model,val)[0],test_bpc=evaluate(model,test)[0])
    atomic(path,lambda p:p.write_text(json.dumps(report,indent=2)+'\n'))
    return report


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('text',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--full',action='store_true',help='384 steps, three seeds. Default is smoke test.')
    options=parser.parse_args()
    torch.set_num_threads(1)
    data=corpus(options.text)
    options.out.mkdir(parents=True,exist_ok=True)
    steps=384 if options.full else 8
    stamp=signature(steps)
    rows=[]
    for i,seed in enumerate([17,43,91] if options.full else [17]):
        for kind in KINDS[i:]+KINDS[:i]:
            if (options.out/'STOP').exists():
                print('Paused. Rename STOP to resume.')
                sys.exit(0)
            r=run(data,options.out,kind,seed,steps,stamp)
            if r is None:
                print('Paused. Resume from last saved checkpoint.')
                sys.exit(0)
            rows.append(r)
    result=dict(torch=torch.__version__,smoke=not options.full,steps=steps,batch=8,
                context=CONTEXT,learning_rate=.0003,runs=rows)
    atomic(options.out/'large.json',lambda p:p.write_text(json.dumps(result,indent=2)+'\n'))

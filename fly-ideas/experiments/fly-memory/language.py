"""Small CPU pilot. All four models train on exactly the same windows per seed."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import subprocess
import time
import torch
from torch import nn
from torch.nn import functional as F

HERE = Path(__file__).resolve().parent
DIGEST = '86c4e6aa9db7c042ec79f339dcb96d42b0075e16b8fc2e86bf0ca57e2dc565ed'
KINDS = ('fly','shuffle','gru','transformer')
CONTEXT = 64
STEPS = 384


def projection(seed=None):
    cmd=['node',str(HERE/'topology.js')]
    if seed is not None:
        cmd.append(str(seed))
    g=json.loads(subprocess.check_output(cmd))
    p=torch.zeros(g['columns'],len(g['rows']))
    for j,r in enumerate(g['rows']):
        p[r,j]=1/math.sqrt(len(r))
    return p


class Model(nn.Module):
    def __init__(self,kind,seed,large=False):
        super().__init__()
        self.kind=kind
        d={'fly':64,'shuffle':64,'gru':208,'transformer':104}[kind]
        if large:
            d={'fly':2048,'shuffle':2048,'gru':2064,'transformer':600}[kind]
        self.embedding=nn.Embedding(65,d)
        if kind=='transformer':
            self.pos=nn.Parameter(torch.randn(CONTEXT,d)*.02)
            self.blocks=nn.ModuleList([nn.TransformerEncoderLayer(
                d,4,d*4,dropout=0.,batch_first=True,norm_first=True,
                activation='gelu') for _ in range(6 if large else 2)])
            self.norm=nn.LayerNorm(d)
            self.register_buffer('mask',torch.ones(CONTEXT,CONTEXT,dtype=torch.bool).triu(1))
        else:
            self.gru=nn.GRU(d,d,batch_first=True)
        if kind in ('fly','shuffle'):
            self.register_buffer('proj',projection(seed if kind=='shuffle' else None))
            self.pn=nn.Linear(d,self.proj.size(0),bias=False)
            d=self.proj.size(1)
        self.output=nn.Linear(d,65)

    def forward(self,tokens):
        x=self.embedding(tokens)
        if self.kind=='transformer':
            t=x.size(1)
            x=x+self.pos[:t]
            for block in self.blocks:
                x=block(x,src_mask=self.mask[:t,:t],is_causal=True)
            x=self.norm(x)
        else:
            x=self.gru(x)[0]
        if self.kind in ('fly','shuffle'):
            # Fold two linear maps into one. Keep only the largest ~5% responses.
            z=x @ (self.pn.weight.T @ self.proj)
            v,i=z.topk(186,dim=-1,sorted=False)
            x=torch.zeros_like(z).scatter(-1,i,v.relu())
        return self.output(x)


def corpus(path):
    raw=Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest()!=DIGEST:
        raise ValueError('Wrong source bytes')
    a,b=len(raw)*9//10,len(raw)*95//100
    vocab=sorted(set(raw[:a]))
    assert len(vocab)==65
    index={v:i for i,v in enumerate(vocab)}
    tokens=torch.tensor([index[x] for x in raw])
    return vocab,tokens[:a],tokens[a:b],tokens[b:]


def loss(model,block):
    logits=model(block[:,:-1])
    return F.cross_entropy(logits.reshape(-1,65),block[:,1:].reshape(-1))


@torch.no_grad()
def evaluate(model,data):
    model.eval()
    blocks=data[:8193].unfold(0,65,64)
    assert blocks.shape==(128,65)
    started=time.perf_counter()
    scores=[loss(model,b).item()/math.log(2) for b in blocks.split(8)]
    return sum(scores)/len(scores),time.perf_counter()-started


def train(kind,seed,data,folder,steps=STEPS):
    vocab,train,val,test=data
    torch.manual_seed(seed)
    windows=torch.randint(len(train)-CONTEXT,(steps,8,1),
                          generator=torch.Generator().manual_seed(seed+500))
    model=Model(kind,seed)
    opt=torch.optim.AdamW(model.parameters(),lr=.003)
    samples=[]
    start=time.perf_counter()
    for i,starts in enumerate(windows):
        opt.zero_grad(set_to_none=True)
        cost=loss(model,train[starts+torch.arange(CONTEXT+1)])
        cost.backward()
        nn.utils.clip_grad_norm_(model.parameters(),1.,error_if_nonfinite=True)
        opt.step()
        if (i+1)%64==0:
            samples.append(cost.item()/math.log(2))
    elapsed=time.perf_counter()-start
    val_bpc,_=evaluate(model,val)
    test_bpc,eval_s=evaluate(model,test)
    record=dict(kind=kind,seed=seed,params=sum(p.numel() for p in model.parameters()),
                steps=steps,train_s=elapsed,eval_s=eval_s,train_snapshot_bpc=samples,
                validation_bpc=val_bpc,test_bpc=test_bpc)
    name=folder/f'{kind}-{seed}'
    torch.save(dict(model=model.state_dict(),vocab=vocab,kind=kind,seed=seed),name.with_suffix('.pt'))
    name.with_suffix('.tmp').write_text(json.dumps(record))
    name.with_suffix('.tmp').replace(name.with_suffix('.json'))
    return record


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('text',type=Path)
    parser.add_argument('out',type=Path)
    args=parser.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    torch.set_num_threads(1)
    data=corpus(args.text)
    results=[]
    for i,seed in enumerate((17,43,91)):
        for kind in KINDS[i:]+KINDS[:i]:
            path=args.out/f'{kind}-{seed}.json'
            if path.exists():
                result=json.loads(path.read_text())
                assert result['steps']==STEPS and result['seed']==seed and result['kind']==kind
            else:
                result=train(kind,seed,data,args.out)
            results.append(result)
            print(json.dumps(result),flush=True)
    (args.out/'language.json').write_text(json.dumps(dict(torch=torch.__version__,
        context=CONTEXT,batch=8,sha256=DIGEST,runs=results),indent=2)+'\n')


if __name__=='__main__':
    main()

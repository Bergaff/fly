"""Small frozen retrieval comparison. No personal data and no training on the test set."""
from study import unit, projection, activation, winners, connect, D
from inputs import fetch, pairs, norm
from pathlib import Path
from time import perf_counter as clock
import numpy as np
import onnxruntime as rt
from tokenizers import Tokenizer
import argparse
import json

SEED = 440000


def features(text):
    # Same set as v3, keeping strings until the collision check.
    words = norm(text).split()
    ids = {'='+w for w in words}
    for w in words:
        s = '^'+w+'$'
        for k in (3,4):
            ids.update(s[j:j+k] for j in range(len(s)-k+1))
    return ids


def candidates(scores):
    ranked = np.argsort(-scores,axis=1,kind='stable')
    first = ranked[:,0]
    best,second = np.take_along_axis(scores,ranked[:,:2],axis=1).T
    return first,best,best-second


def decisions(row,n,threshold,gap):
    pred,best,margin = row
    accept = (best>=threshold)&(margin>=gap)&(margin>1e-8)
    match = pred[:n]==np.arange(n)
    return dict(correct=int((match&accept[:n]).sum()),false=int(accept[n:].sum()),
                top=int((match&(margin[:n]>1e-8)).sum()),wrong=int((~match&accept[:n]).sum()))


def calibrate(row,n):
    choices = []
    for t in range(102):
        for g in (0.,0.02,0.05,0.1):
            hits = decisions(row,n,t/100,g)
            if hits['false']/n<=0.05:
                choices.append((-hits['correct'],hits['false'],t/100,g))
    return min(choices)[2:]


def experiment(root):
    data = pairs(root)
    tokfile = fetch(root,'tokenizer.json')
    file = fetch(root,'model_quantized.onnx')
    config = rt.SessionOptions()
    config.intra_op_num_threads = config.inter_op_num_threads = 1
    t = clock()
    model = rt.InferenceSession(str(file),sess_options=config,providers=['CPUExecutionProvider'])
    tok = Tokenizer.from_file(str(tokfile))
    tok.enable_truncation(max_length=128)
    tok.no_padding()
    setup = clock()-t
    def encode(s):
        ids = np.asarray([tok.encode(s).ids],dtype=np.int64)
        out = model.run(None,dict(input_ids=ids,attention_mask=np.ones_like(ids),
                                  token_type_ids=np.zeros_like(ids)))[0]
        return out[0].mean(axis=0)
    report = {}
    locks = {}
    n = len(data['train'])//2
    assert n==64
    for part in ('train','test'):
        records = data[part]
        texts = [r[k] for k in ('text_1','text_2') for r in records]
        k = len(records)
        t = clock()
        emb = unit(np.stack([encode(s) for s in texts]))
        seconds = clock()-t
        assert emb.shape==(2*k,384)
        words = [features(s) for s in texts]
        lexical = np.array([[2*len(q & a)/(len(q)+len(a)) for a in words[:k]] for q in words[k:]])
        semantic = emb[k:] @ emb[:k].T
        matrices = dict(dice=lexical,mini=semantic,mix=(lexical+semantic)/2)
        proj = projection(emb.shape[1],SEED)
        x = unit(emb @ proj.astype('f4'))
        for m in ['real','swap']:
            a,graph_size,_ = activation(x,connect(m,SEED)[0])
            binary = winners(a)
            matrices[m] = binary[k:] @ binary[:k].T
        # All archives hold original keys for display. Scores use only the displayed method.
        keys = 1024+sum(len(s.encode())+13 for s in texts[:k])
        base = file.stat().st_size+tokfile.stat().st_size+keys
        full = base+emb[:k].nbytes
        sparse = base+proj.nbytes+graph_size+k*128
        sizes = dict(dice=keys,mini=full,mix=full,real=sparse,swap=sparse)
        assert max(sizes.values())<=160*1024**2
        report[part] = dict(ids=[r['id'] for r in records],methods={})
        for m,matrix in matrices.items():
            row = candidates(matrix)
            if part=='train':
                locks[m] = calibrate(row,n)
            decision = decisions(row,n,*locks[m])
            report[part]['methods'][m] = dict(**decision,threshold=locks[m],bytes=sizes[m],
                first=row[0].tolist(),score=row[1].tolist(),gap=row[2].tolist())
        report[part]['encode_seconds'] = seconds
    return dict(n=n,setup=setup,model_bytes=file.stat().st_size,tokenizer_bytes=tokfile.stat().st_size,**report)


if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--cache',type=Path,default=Path('local-runs/cache'))
    parser.add_argument('--out',type=Path,default=Path('local-runs/retrieval.json'))
    args = parser.parse_args()
    args.out.parent.mkdir(parents=True,exist_ok=True)
    results = experiment(args.cache)
    with args.out.open('x') as out:
        json.dump(results,out)

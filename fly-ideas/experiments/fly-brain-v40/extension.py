from study import DOMAINS, stream, projection, unit, connect, activation, winners, learn, dataset
from analyze import metrics, paired, dump
import numpy as np
from pathlib import Path
import argparse

RULES = ('real','k16','hebb','fly_replay')
GRAPHS = ('real','swap','free')


def cross(data,seed):
    raw,center,y,z,trace = stream(data,seed)
    x = unit((raw-center) @ projection(raw.shape[1],seed).astype('f4'))
    scores = {}
    for graph in GRAPHS:
        a,b,_ = activation(x,connect(graph,seed)[0])
        x64 = winners(a)
        for rule in RULES:
            encoded = winners(a,16) if rule=='k16' else x64
            hits,mem,_,_ = learn(encoded,y,z,rule,seed)
            assert mem+1024+center.nbytes+raw.shape[1]*274+b<=512*1024
            scores[graph+'_'+rule] = hits
    return dict(seed=seed,trace=trace,scores=scores)


def analyze_cross(rows):
    assert len(rows)==144
    contrasts,changes,means = [],[],{}
    for i,d in enumerate(DOMAINS):
        group = [r for r in rows if r['domain']==d]
        assert [r['seed'] for r in group]==[1400001+100000*i+997*j for j in range(48)]
        vectors = {m:np.array([metrics(r['scores'][m])['final'] for r in group]) for m in group[0]['scores']}
        means[d] = {m:v.mean() for m,v in vectors.items()}
        for j,rule in enumerate(RULES):
            v = vectors['real_'+rule]
            for k,control in enumerate(GRAPHS[1:]):
                contrasts.append(dict(domain=d,rule=rule,control=control,
                    **paired(v-vectors[control+'_'+rule],55000+i*100+j*10+k)))
            if j:
                changes.append(dict(domain=d,rule=rule,**paired(v-vectors['real_real'],56000+i*10+j)))
    return dict(means=means,contrasts=contrasts,changes=changes,
                joint={m:all(r['equivalent'] for r in contrasts if r['rule']==m) for m in RULES})


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--cache',type=Path,default=Path('local-runs/cache'))
    p.add_argument('--dest',type=Path,default=Path('local-runs/extra'))
    args = p.parse_args()
    args.dest.mkdir(exist_ok=True,parents=True)
    records = []
    for i,d in enumerate(DOMAINS):
        data = dataset(args.cache,d)
        for j in range(48):
            seed = 1400001+100000*i+997*j
            records.append(dict(domain=d,**cross(data,seed)))
            if j%12==11:
                print(d,j+1,flush=True)
    dump(args.dest/'extra.json',records)
    dump(args.dest/'extra-analysis.json',analyze_cross(records))

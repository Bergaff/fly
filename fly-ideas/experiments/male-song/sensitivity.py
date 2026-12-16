"""Exploratory audit of censoring and repeated input trains after initial sweep."""
from pathlib import Path
import csv
import json
import sys
import numpy as np
from analyze import fit,select
from lif import simulate
from sweep import SEED, LIMIT, design, stimuli, ORDER


def replay(g, point, index, repeat, limit):
    # Hold all intrinsic properties and the motor train fixed; redraw only
    # auditory participation and jitter. Same draws as primary if repeat=0.
    params, trains, _ = stimuli(g,point,SEED+1+index)
    if repeat:
        _, redrawn, _ = stimuli(g,point,SEED+1+index+repeat*4096)
        trains[:6] = redrawn[:6]
    block = np.zeros(len(g['nodes']),bool)
    block[np.concatenate([g[k] for k in ('aPN1','pIP10','DNa02')])] = True
    args=(g['ptr'],g['targets'],g['weight'],g['sign'])
    counts=[]
    for j,(drive,times) in enumerate(trains):
        if j==6:
            block[g['vPN1']]=True
        c,visits=simulate(*args,drive,times,block,348,*params)
        if visits<0:
            return dict(index=index,repeat=repeat,aborted=ORDER[j])
        counts.append(c)
    c=np.stack(counts,axis=1)
    l=c[g['pC2l']].sum(axis=0)
    d=c[g['dPR1']].sum(axis=0)
    a,b=fit(l)
    passed = l[0]>=5 and a<=.30 and b<=.35 and d[6]>=3 and d[6]>d[7]
    weak,strict=select(c)
    mask=~block
    mask[g['dPR1']]=False
    return dict(index=index,repeat=repeat,pC2l=l[:5].tolist(),fit_mae=a,test_mae=b,
                qualified=bool(passed),focus=c[g['nodes']==16767][0].tolist(),
                weak=int(sum(weak[mask])),strict=int(sum(strict[mask])))


def audit(folder,report):
    with (report/'runs.csv').open() as f:
        rows=list(csv.DictReader(f))
    d=design()
    g=dict(np.load(folder/'graph.npz'))
    best=[int(r['index']) for r in rows if r['fit']=='1']
    lost=[int(r['index']) for r in rows if r['state'].startswith('limit')]
    sample=np.random.default_rng(12831).choice(lost,size=64,replace=False)
    return dict(redraws=[replay(g,d[i],i,k,LIMIT) for i in best for k in range(65)],
                raised_limit=[replay(g,d[i],int(i),0,4*LIMIT) for i in sample])


if __name__=='__main__':
    print(json.dumps(audit(*map(Path,sys.argv[1:])),indent=2,allow_nan=False))

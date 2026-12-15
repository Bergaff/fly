"""Reconstruct strict joint responses in the new #1810 auditory repetitions."""
import json
from pathlib import Path
import sys
import numpy as np
from direct import HERE, SEED, design, load, stimuli
from lif import simulate
from analyze import select
from social_check import score


def check(folder):
    g,_=load(folder)
    idx=1810
    point=design()[idx]
    targets=json.loads((HERE/'audit.json').read_text())['Deutsch']
    rows=json.loads((HERE/'social.json').read_text())['rows']
    params,trains,_=stimuli(g,point,SEED+1+idx)
    blocked=np.zeros(len(g['nodes']),bool)
    blocked[np.concatenate([g[k] for k in ('aPN1','pIP10','DNa02')])]=True
    mask=~blocked
    mask[np.concatenate([g['vPN1'],g['dPR1']])]=False

    def spikes(train,b):
        c,n=simulate(g['ptr'],g['targets'],g['weight'],g['sign'],*train,b,348,*params)
        assert n>=0
        return c

    motor_mask=blocked.copy()
    motor_mask[g['vPN1']]=True
    motor=[spikes(t,motor_mask) for t in trains[6:]]
    counts=np.zeros(len(mask),int)
    extra=np.zeros_like(counts)
    results=[]
    for row in rows:
        if 'aborted' in row:
            continue
        _,audio,_=stimuli(g,point,SEED+1+idx+row['repeat']*4096)
        c=np.stack([spikes(t,blocked) for t in audio[:6]]+motor,axis=1)
        assert c[g['pC2l'],:5].sum(0).tolist()==row['pC2l']
        weak,strict=select(c)
        assert (weak&mask).sum()==row['weak'] and (strict&mask).sum()==row['strict']
        hit=strict&mask
        ctrl=np.maximum(c[:,3],c[:,4])
        extended=hit&(c[:,0]>ctrl)&(2*c[:,0]>=3*ctrl)
        counts+=hit
        extra+=extended
        if score([row],targets)['6B_group']['both']:
            results.append(dict(repeat=row['repeat'],hits=[
                dict(id=int(g['nodes'][i]),type=str(g['types'][i]),spikes=c[i].tolist())
                for i in np.flatnonzero(hit)]))
    ranking=[dict(id=int(g['nodes'][i]),type=str(g['types'][i]),
                  strict=int(counts[i]),extended=int(extra[i]))
             for i in np.argsort(-counts) if counts[i]]
    return dict(eligible=int(mask.sum()),complete=sum('aborted' not in r for r in rows),
                dPR1=[int(x[g['dPR1']].sum()) for x in motor],matched=results,ranking=ranking)


if __name__=='__main__':
    print(json.dumps(check(Path(sys.argv[1])),indent=2))

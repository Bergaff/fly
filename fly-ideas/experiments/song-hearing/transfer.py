"""Forward test of the selected local parameters with the full graph restored."""
import json
from pathlib import Path
import sys
import numpy as np
from direct import load, HERE, TRAIN, REPEATS, IPI, events, design, stimuli, SEED
from recorded import recorded


def run(folder, config=None, include=None, remove=None, track=False, limit=20_000_000):
    g,_=load(folder)
    config=config or json.loads((HERE/'direct.json').read_text())['selected']['peak_40']
    idx=config['index']
    pt=design()[idx]
    params=stimuli(g,pt,SEED+1+idx)[0]
    # Five times the budget for a train of 40 rather than eight pulses.
    params=(*params[:-2],limit,params[-1])
    blocked=np.zeros(len(g['nodes']),bool)
    blocked[np.concatenate([g[k] for k in ('aPN1','DNa02','pIP10')])]=True
    probe=np.zeros_like(blocked)
    probe[g['vPN1']]=True
    if track or remove:
        edges=np.flatnonzero(np.isin(g['targets'],g['vPN1']))
        src=np.searchsorted(g['ptr'],edges,side='right')-1
        neg=(g['sign'][src]==-1)|((g['sign'][src]==2)&(params[3]<0))
        src=src[neg]
        edges=edges[neg]
        if remove:
            selected=np.ones(len(src),bool) if remove=='all' else g['types'][src]==remove
            g['weight'][edges[selected]]=0.
    output=[]
    for col,ipi in enumerate(IPI):
        for j in range(REPEATS):
            if include is not None and (int(ipi),j) not in include:
                continue
            draws,jitter=events(int(col not in TRAIN),j)
            p=np.full(40,.7+.3*pt[8])
            p[1:]*=1-np.exp(-(ipi/(10+22*pt[9]))**2)
            pulse,k=np.nonzero(draws<p[:,None])
            t=pulse*ipi+jitter[pulse,k]
            order=t.argsort()
            counts,used,trace=recorded(g['ptr'],g['targets'],g['weight'],g['sign'],
                g['aPN1'][k[order]],t[order],blocked,40*ipi+60,*params,probe)
            row=dict(ipi=int(ipi),repeat=j,visits=abs(int(used)),complete=bool(used>=0))
            if used>=0:
                assert trace.sum()==counts[probe].sum()
                from scipy.signal import lfilter
                peak=lfilter([1],[1,-np.exp(-1/500)],trace).max()
                row.update(peak=float(peak),vPN1=counts[probe].tolist(),pC2l=int(counts[g['pC2l']].sum()))
                if track:
                    from collections import Counter
                    gross=Counter()
                    for i,e in zip(src,edges):
                        if counts[i]:
                            gross[str(g['types'][i])]+=int(g['weight'][e]*counts[i])
                    row['gross']=dict(gross)
            output.append(row)
    return dict(config=config,rows=output)


if __name__=='__main__':
    print(json.dumps(run(Path(sys.argv[1])),indent=2))

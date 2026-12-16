"""Exploratory paired check on non-censored full-network trials."""
from pathlib import Path
import json
import sys
import numpy as np
from direct import HERE, load, design, SEED, stimuli, IPI, TRAIN, direct, events


def paired(folder,data=None):
    g,w=load(folder)
    data=data or json.loads((HERE/'stable.json').read_text())['full']
    i=data['config']['index']
    pt=design()[i]
    params,_,_=stimuli(g,pt,SEED+1+i)
    out={}
    for col,interval in enumerate(IPI):
        valid=[r for r in data['rows'] if r['complete'] and r['ipi']==interval]
        if not valid:
            out[str(interval)]={'n':0}
            continue
        direct_counts=[]
        for r in valid:
            draws,jit=events(int(col not in TRAIN),r['repeat'])
            _,n,_=direct(w,params[0][g['vPN1']],params[1],params[5],params[7],
                         draws,jit,interval,40,.7+.3*pt[8],10+22*pt[9])
            direct_counts.append(n)
        full=np.array([sum(r['vPN1']) for r in valid])
        out[str(interval)]=dict(n=len(valid),direct=sum(direct_counts),full=int(full.sum()),
                                fewer_full=int((full<direct_counts).sum()))
    return out


if __name__=='__main__':
    print(json.dumps(paired(Path(sys.argv[1])),indent=2))

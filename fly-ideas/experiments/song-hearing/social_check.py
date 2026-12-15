"""Exploratory comparison. One parameter set, no refitting. New auditory events."""
from pathlib import Path
import json
import sys
import numpy as np
from direct import HERE, design, load
from sensitivity import replay
from sweep import LIMIT


def score(rows,targets):
    valid=[r for r in rows if 'aborted' not in r]
    out={'attempted':len(rows),'complete':len(valid)}
    x=np.array([r['pC2l'] for r in valid]).reshape(-1,5)[:,[1,0,3,2,4]]
    if not len(x):
        return out
    out['median_counts']=np.median(x,axis=0).tolist()
    out['enough']=int(sum(x[:,1]>=5))
    y=x[x[:,1]>=5]
    for k,target in targets.items():
        z=target['normalized_target']
        d=abs(y/y[:,1,None]-z)
        fitted=d[:,[0,3]].mean(1)<=.30
        held=d[:,[2,4]].mean(1)<=.35
        out[k]=dict(fit=int(fitted.sum()),both=int((fitted&held).sum()),
                    pooled_shape=(x.sum(0)/x[:,1].sum()).tolist() if x[:,1].sum() else None)
    return out


if __name__=='__main__':
    g,_=load(Path(sys.argv[1]))
    previous=json.loads((HERE.parent/'male-song/extra.json').read_text())['redraws'][1:]
    targets=json.loads((HERE/'audit.json').read_text())['Deutsch']
    point=design()[1810]
    new=[replay(g,point,1810,k,LIMIT) for k in range(65,193)]
    print(json.dumps(dict(old=score(previous,targets),new=score(new,targets),rows=new),
                     indent=2,allow_nan=False))

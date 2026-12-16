"""Post hoc check: remove only direct vPN1 -> 16767 contacts on active trials."""
from pathlib import Path
import csv
import json
import sys
import numpy as np
from lif import simulate
from sweep import LIMIT, SEED, stimuli, design


def audit(folder,report):
    g=dict(np.load(folder/'graph.npz'))
    with (report/'runs.csv').open() as f:
        hits=[r for r in csv.DictReader(f) if r['state']=='complete' and int(r['id16767_36'])]
    j = np.flatnonzero(g['nodes']==16767).item()
    block=np.zeros(len(g['nodes']),bool)
    block[np.concatenate([g[k] for k in ('aPN1','pIP10','DNa02')])]=True
    weights = g['weight'].copy()
    inputs = {}
    inhibitory = []
    for key in ('vPN1','pIP10','aPN1'):
        inputs[key]={}
        for i in g[key]:
            start,end=g['ptr'][i:i+2]
            edges=start+np.flatnonzero(g['targets'][start:end]==j)
            if len(edges):
                inputs[key][str(g['nodes'][i])]=float(g['weight'][edges].sum()*g['sign'][i])
                if key=='vPN1':
                    weights[edges]=0
                    inhibitory.append(i)
    p=design()
    results=[]
    for row in hits:
        i=int(row['index'])
        params,trains,_=stimuli(g,p[i],SEED+1+i)
        values=[]
        for w in (g['weight'],weights):
            c,visits=simulate(g['ptr'],g['targets'],w,g['sign'],*trains[0],block,348,*params)
            values.append(int(c[j]) if visits>0 else None)
            if w is g['weight']:
                incoming=int(c[inhibitory].sum())
                if values[0]!=int(row['id16767_36']):
                    raise ValueError('Replay mismatch')
        results.append([i,incoming,*values])
    return dict(direct_signed_weights=inputs,
                upper_bound_direct_command=float(sum(inputs['pIP10'].values())/(1-np.exp(-9/32))),
                minimum_threshold=105*.8,
                columns=['index','presynaptic_vPN1_spikes','intact','removed'], rows=results)


if __name__=='__main__':
    print(json.dumps(audit(*map(Path,sys.argv[1:])),indent=2))

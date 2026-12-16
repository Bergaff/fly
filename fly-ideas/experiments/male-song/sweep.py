"""Resumable sweep. Chunks contain sparse per-cell spike counts, never voltages."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import time
import numpy as np
import numba
import scipy
from scipy.stats import qmc
from lif import simulate
from prepare import sha, FILES

SEED = 41197
N = 2048
CHUNK = 16
LIMIT = 4_000_000
ORDER = ('36','16','76','56','96','irregular','pIP10','DNa02')
HERE = Path(__file__).resolve().parent


def design():
    return qmc.Sobol(10, scramble=True, seed=SEED).random_base2(11)


def stimuli(g, point, seed):
    rng = np.random.default_rng(seed)
    n = len(g['nodes'])
    theta = (105+110*point[0])*(1+point[1]*rng.uniform(-.2,.2,n))
    params = (theta,12+20*point[2],.7+.9*point[3],1 if point[4]<.25 else -1,
              1+int(3*point[5]),2+int(4*point[6]),LIMIT,35+90*point[7])
    # Shared random draws for corresponding pulse numbers across IPI conditions.
    inputs = g['aPN1']
    draws = rng.random((18,len(inputs)))
    jitter = rng.integers(0,3,size=draws.shape)
    trains = []
    for ipi in (36,16,76,56,96,36):
        starts = np.arange(0,288,ipi) if len(trains)<5 else np.array([0,24,72,96,144,168,216,252])
        p = np.full(len(starts), .7+.3*point[8])
        p[1:] *= 1-np.exp(-(ipi/(10+22*point[9]))**2)
        pulse,source = np.nonzero(draws[:len(starts)] < p[:,None])
        times = starts[pulse]+jitter[pulse,source]
        order = np.argsort(times)
        trains.append((inputs[source[order]],times[order]))
    # Independent deterministic coordinate for command rate.
    period = int(rng.integers(9,19))
    for k in ORDER[-2:]:
        starts = np.arange(0,288,period)
        trains.append((np.tile(g[k],len(starts)),np.repeat(starts,len(g[k]))))
    return params,trains,period


def trial(g,point,index):
    params,trains,period = stimuli(g,point,SEED+1+index)
    blocked = np.zeros(len(g['nodes']),bool)
    blocked[np.concatenate([g[k] for k in ('aPN1','pIP10','DNa02')])] = True
    args = (g['ptr'],g['targets'],g['weight'],g['sign'])
    visits = np.zeros(len(ORDER),np.int64)
    spikes = []
    for i,(drive,times) in enumerate(trains):
        if i==6:
            blocked[g['vPN1']]=True
        counts,visits[i] = simulate(*args,drive,times,blocked,348,*params)
        if visits[i]<0:
            return visits,period,np.empty(0,np.int32),np.empty((0,len(ORDER)),np.int16)
        spikes.append(counts)
    spikes = np.stack(spikes,axis=1)
    active = np.flatnonzero(spikes.any(axis=1)).astype(np.int32)
    return visits,period,active,spikes[active]


def signature(folder):
    meta=json.loads((folder/'graph.json').read_text())
    if meta['input_sha256'] != FILES or sha(folder/'graph.npz') != meta['graph_sha256']:
        raise ValueError('Input hashes do not match')
    return hashlib.sha256(json.dumps([meta['graph_sha256'],numba.__version__,
        scipy.__version__,np.__version__,*[sha(HERE/f) for f in ('prepare.py','lif.py','sweep.py')]]).encode()).hexdigest()


def run(folder,out,shard,shards,end):
    sig = signature(folder)
    out.mkdir(exist_ok=True,parents=True)
    data = dict(np.load(folder/'graph.npz'))
    points=design()
    start=time.monotonic()
    for block in range(shard,end//CHUNK,shards):
        if (out/'STOP').exists():
            break
        path = out/f'part-{block:03}.npz'
        if path.exists():
            with np.load(path) as old:
                if old['sig'].item()!=sig or old['block'].item()!=block:
                    raise ValueError('Different code, input or environment. Use a new folder.')
            continue
        results=[trial(data,points[i],i) for i in range(block*CHUNK,(block+1)*CHUNK)]
        visits,period,ids,counts=zip(*results)
        tmp = path.with_suffix(f'.{os.getpid()}.tmp')
        with tmp.open('wb') as f:
            np.savez_compressed(f,sig=sig,block=block,visits=visits,period=period,
                                ptr=np.cumsum([0]+list(map(len,ids))),
                                ids=np.concatenate(ids),counts=np.vstack(counts))
        tmp.replace(path)
        print(f'block {block} of 0..127, complete {sum(bool(len(a)) for a in ids)}/16, '
              f'elapsed {time.monotonic()-start:.1f}s',flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('graph',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--shards',type=int,default=1)
    p.add_argument('--shard',type=int,default=0)
    p.add_argument('--end',type=int,default=N)
    a=p.parse_args()
    if not (0<=a.shard<a.shards and 0<a.end<=N and a.end%CHUNK==0):
        p.error('Check shard number and --end (multiple of 16)')
    run(a.graph,a.out,a.shard,a.shards,a.end)

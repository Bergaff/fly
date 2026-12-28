"""Public inputs, clean train/test splits and exact stream generation."""
import os
for key in ('OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','OMP_NUM_THREADS','VECLIB_MAXIMUM_THREADS'):
    os.environ[key]='1'

import io
import sys
import json
import zipfile
import hashlib
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
OLD = HERE.parent/'fly-brain-v40'
for script,digest in [('study.py','8e5c8a7f80c79620f883cd20f910bf3b626b3e623420e6d4aa604fd17d4a53fa'),
                      ('inputs.py','292513f8b72574ebf165fb5a3a7ef87d93decff619f77c7428bb6ba534af9041')]:
    raw = (OLD/script).read_bytes().replace(b'\r\n',b'\n')
    if hashlib.sha256(raw).hexdigest()!=digest:
        raise ValueError(f'Version 4.0 changed: {script}')
sys.path.insert(0,str(OLD))
import inputs as sources
from study import connect, projection, unit, activation, N, D
sys.path.remove(str(OLD))

DOMAINS = ('pen','letter','har','mfeat','segment')
COUNTS = {'balanced':48,'skew':24}
sources.FILES.update({
    'mfeat.zip':(sources.UCI+'72/multiple+features.zip','898a50a7637f1ed5a8cee2493aaa0e7f4d52795c412f59b0969ec7c3046ee7bd'),
    'segment.zip':(sources.UCI+'50/image+segmentation.zip','db4297f9a7d6acfe63495452118bdeff9c0d0eab14c75bd0ee7678f79f488914')
})


def dataset(root,name):
    if name in DOMAINS[:3]:
        return sources.dataset(root,name)
    with zipfile.ZipFile(sources.fetch(root,name+'.zip')) as z:
        if name=='mfeat':
            x = np.loadtxt(io.BytesIO(z.read('mfeat-pix')),dtype='f4')
            assert x.shape==(2000,240)
            y = np.arange(len(x))//200
            mask = np.arange(len(x))%200<150
            splits = [(x[m],y[m],np.flatnonzero(m)) for m in (mask,~mask)]
        else:
            assert name=='segment'
            splits = []
            for part in ('data','test'):
                lines = z.read('segmentation.'+part).decode().splitlines()[5:]
                rows = [s.split(',') for s in lines if s.strip()]
                names = sorted({r[0] for r in rows})
                if not splits:
                    order = names
                assert order==names and len(names)==7
                x = np.array([r[1:] for r in rows],dtype='f4')
                y = np.array([order.index(r[0]) for r in rows])
                splits.append((x,y,np.arange(len(y))))
    seen,clean = set(),[]
    for x,y,ids in splits:
        assert np.isfinite(x).all()
        keep = []
        for j,row in enumerate(x):
            k = tuple(row)
            if k not in seen:
                seen.add(k)
                keep.append(j)
        clean.append((x[keep],y[keep],ids[keep]))
    return clean


def seeds(d,mode):
    first = 510001+100000*DOMAINS.index(d)+(1000000 if mode=='skew' else 0)
    return [first+997*i for i in range(COUNTS[mode])]


def stream(data,seed,mode):
    (train,y,ids),(test,z,refs) = data
    gen = np.random.default_rng(seed)
    all_classes = np.unique(y)
    classes = gen.permutation(all_classes)[:min(10,len(all_classes)//2*2)]
    cal,learn,check = [],[],[]
    for j,c in enumerate(classes):
        size = 20 if mode=='balanced' else (24 if j%2==0 else 8)
        chosen = gen.choice(np.flatnonzero(y==c),size+5,replace=False)
        cal.extend(chosen[:5])
        learn.extend(chosen[5:])
        check.extend(gen.choice(np.flatnonzero(z==c),32,replace=False))
    learn = np.array(learn).reshape(len(classes)//2,-1)
    for block in learn:
        gen.shuffle(block)
    learn = learn.ravel()
    assert len(set(cal+learn.tolist()))==len(cal)+len(learn)
    assert np.array_equal(z[check],np.repeat(classes,32))
    trace = dict(classes=classes.tolist(),cal=ids[cal].tolist(),train=ids[learn].tolist(),test=refs[check].tolist())
    raw = np.concatenate((train[learn],test[check]))
    center = train[cal].mean(axis=0)
    labels = np.searchsorted(np.sort(classes),y[learn])
    targets = np.searchsorted(np.sort(classes),z[check])
    proj = projection(raw.shape[1],seed)
    x = unit((raw-center) @ proj.astype('f4'))
    return x,labels,targets,trace,center.nbytes+proj.nbytes


def ranking(x,rows):
    a,b,_ = activation(x,rows)
    # Keep the 64 highest; use the lowest cell index for exact ties at the cutoff.
    cut = np.partition(a,-64,axis=1)[:,-64,None]
    mask = a>cut
    tie = a==cut
    mask |= tie & (np.cumsum(tie,axis=1,dtype=np.int32)<=(64-mask.sum(axis=1))[:,None])
    idx = np.nonzero(mask)[1].reshape(len(a),64)
    values = np.take_along_axis(a,idx,axis=1)
    return np.take_along_axis(idx,np.argsort(-values,axis=1,kind='stable'),axis=1).astype('u2'),b

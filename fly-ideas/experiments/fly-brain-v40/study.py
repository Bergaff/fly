"""One-pass class-incremental benchmark. All temperatures and steps are fixed."""
import os
for key in ('OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','OMP_NUM_THREADS','VECLIB_MAXIMUM_THREADS'):
    os.environ[key]='1'

import json
from time import perf_counter as clock
import numpy as np
from scipy.sparse import csr_matrix
from inputs import dataset, graph, sha

DOMAINS = ('pen','letter','har')
METHODS = ('real','swap','free','k16','k256','n1024','n2048','no_degree','amplitude',
           'dense','hebb','fly_replay','direct','replay','centroid','slda','hopfield')
D = 274
N = 3715
rng = np.random.default_rng


def unit(x):
    return x / np.maximum(np.linalg.norm(x,axis=1,keepdims=True),1e-12)


def projection(dim,seed):
    return rng(seed+1).integers(0,2,(dim,D),dtype=np.int8)*2-1


def connect(mode,seed):
    if mode=='free':
        gen = rng(seed+2)
        return [gen.choice(D,6,replace=False).tolist() for _ in range(N)],0
    assert mode in ('real','swap')
    out, offset, swaps = [], 0, 0
    gen = rng(seed+3)
    for part in graph():
        rows = [set(r) for r in part['inputs']]
        if mode=='swap':
            edges = [(i,v) for i,r in enumerate(part['inputs']) for v in r]
            rand = gen.integers(len(edges),size=(20*len(edges),2)).tolist()
            for a,b in rand:
                i,u = edges[a]
                j,v = edges[b]
                if v in rows[i] or u in rows[j]:
                    continue
                rows[i].remove(u)
                rows[i].add(v)
                rows[j].remove(v)
                rows[j].add(u)
                edges[a],edges[b] = (i,v),(j,u)
                swaps += 1
        assert np.array_equal(np.bincount(sum(part['inputs'],[])),
                              np.bincount([v for r in rows for v in r]))
        assert [len(r) for r in rows]==list(map(len,part['inputs']))
        out.extend([[offset+v for v in sorted(r)] for r in rows])
        offset += len(part['alpn'])
    return out,swaps


def activation(x,rows,scale=True):
    # Packed unsigned 16-bit indices in storage. Sparse working matrix for batches.
    cols = np.asarray([v for r in rows for v in r],dtype=np.uint16)
    ptr = np.cumsum([0]+[len(r) for r in rows]).astype(np.uint16)
    assert ptr[-1]==len(cols)
    mat = csr_matrix((np.ones(len(cols),dtype='f4'),cols,ptr),shape=(len(rows),D))
    a = (mat @ x.T).T.copy()
    if scale:
        a /= np.sqrt(np.diff(ptr).astype('f4'))
    return a,cols.nbytes+ptr.nbytes,len(cols)


def winners(a,k=64,analog=False):
    # Retain row order on ties at the cutoff.
    cut = np.partition(a,-k,axis=1)[:, -k,None]
    mask = a>cut
    tie = a==cut
    mask |= tie & (np.cumsum(tie,axis=1,dtype=np.int32) <= (k-mask.sum(axis=1))[:,None])
    assert np.all(mask.sum(axis=1)==k)
    return unit(a*mask if analog else mask.astype('f4'))


def stream(data,seed):
    (train,y,ids),(test,z,refs) = data
    gen = rng(seed)
    classes = gen.permutation(np.unique(y))[:10]
    cal, learn, check = [],[],[]
    for c in classes:
        sampled = gen.choice(np.flatnonzero(y==c),25,replace=False)
        cal.extend(sampled[:5])
        learn.extend(sampled[5:])
        check.extend(gen.choice(np.flatnonzero(z==c),32,replace=False))
    learn = np.array(learn).reshape(-1,40)
    for block in learn:
        gen.shuffle(block)
    learn = learn.ravel()
    assert not set(cal).intersection(learn)
    assert np.array_equal(z[check],np.repeat(classes,32))
    trace = dict(classes=classes.tolist(),cal=ids[cal].tolist(),train=ids[learn].tolist(),test=refs[check].tolist())
    # Assign IDs by sorted original labels so a tied prediction has no recency cue.
    labels = np.searchsorted(np.sort(classes), y[learn])
    targets = np.searchsorted(np.sort(classes), z[check])
    x = np.concatenate((train[learn],test[check]))
    return x,train[cal].mean(axis=0),labels,targets,trace


def learn(x,labels,targets,m,seed):
    n,d = x.shape
    c = len(labels)//20
    mode = m if m in ('replay','fly_replay','hebb','centroid','slda','hopfield') else 'delta'
    er = mode in ('replay','fly_replay')
    gen = rng(seed+8)
    state = {}
    if mode=='hopfield':
        state['keys'] = np.zeros((len(labels),d),dtype='f4')
        state['vals'] = np.zeros(len(labels),dtype='u1')
    else:
        state['w'] = w = np.zeros((c,d),dtype='f4')
    if mode in ('centroid','slda'):
        state['count'] = count = np.zeros(c,dtype='i4')
        if mode=='slda':
            state['scatter'] = scatter = np.zeros((d,d),dtype='f4')
    if er:
        packed = mode=='fly_replay'
        state['buffer'] = buf = np.zeros((32,64 if packed else d),dtype='u2' if packed else 'f4')
        state['labels'] = saved = np.zeros(32,dtype='u1')
    def update(v,y):
        e = -w @ v
        e[y] += 1
        w[:] += (0.5*e)[:,None]*v
    seen = np.zeros(c,dtype=bool)
    trajectory = []
    train_time, read_time = 0.,0.
    for block in range(c//2):
        t = clock()
        stop = (block+1)*40
        for i in range(stop-40,stop):
            v,y = x[i],labels[i]
            seen[y] = True
            if mode=='hopfield':
                state['keys'][i],state['vals'][i] = v,y
            elif mode in ('slda','centroid'):
                count[y] += 1
                diff = v-w[y]
                w[y] += diff/count[y]
                if mode=='slda':
                    scatter += np.outer(diff,v-w[y])
            elif mode=='hebb':
                w[y] += v
            else:
                update(v,y)
                if er:
                    if i:
                        j = gen.integers(min(i,32))
                        past = buf[j]
                        if packed:
                            past = np.zeros(d,dtype='f4')
                            past[buf[j]] = 0.125
                        update(past,saved[j])
                    j = i if i<32 else gen.integers(i+1)
                    if j<32:
                        buf[j],saved[j] = (np.flatnonzero(v) if packed else v),y
        train_time += clock()-t
        t = clock()
        q = x[len(labels):len(labels)+(block+1)*64]
        if mode=='hopfield':
            logits = 12*(q @ state['keys'][:stop].T)
            weights = np.exp(logits-logits.max(axis=1,keepdims=True))
            scores = weights @ np.eye(c,dtype='f4')[state['vals'][:stop]]
        elif mode in ('slda','centroid'):
            a = w
            if mode=='slda':
                cov = scatter/(stop-int(seen.sum()))
                ridge = 0.1*max(float(np.trace(cov))/d,1e-8)
                a = np.linalg.solve(cov+ridge*np.eye(d,dtype='f4'),w.T).T
            scores = q @ a.T - 0.5*(w*a).sum(axis=1)
        else:
            scores = q @ w.T
        scores[:,~seen] = -np.inf
        pred = scores.argmax(axis=1)
        read_time += clock()-t
        trajectory.append((pred==targets[:len(q)]).reshape(-1,64).sum(axis=1).tolist())
    assert len(trajectory)==c//2
    return trajectory,sum(v.nbytes for v in state.values()),train_time,read_time


def trial(data,seed):
    raw,center,y,z,trace = stream(data,seed)
    t = clock()
    proj = projection(raw.shape[1],seed)
    x = unit((raw-center) @ proj.astype('f4'))
    tx = clock()-t
    header = 1024+proj.nbytes+center.nbytes
    t = clock()
    real,_ = connect('real',seed)
    graph_time = clock()-t
    t = clock()
    a,graph_size,links = activation(x,real)
    ta = clock()-t
    scores, costs = {},{}
    for m in METHODS:
        setup, tcode, b, edges = graph_time, tx, graph_size, links
        t = clock()
        if m in ('swap','free'):
            rows,ns = connect(m,seed)
            if m=='swap':
                trace['swaps'] = ns
                trace['common'] = sum(len(set(u)&set(v)) for u,v in zip(rows,real))
            setup = clock()-t
            t = clock()
            values,b,edges = activation(x,rows)
            encoded = winners(values)
        elif m.startswith('n') and m[1:].isdigit():
            sub = sorted(rng(seed+4).permutation(N)[:int(m[1:])])
            values,b,edges = activation(x,[real[j] for j in sub])
            encoded = winners(values)
        elif m=='no_degree':
            encoded = winners(activation(x,real,False)[0])
        elif m in ('direct','replay','centroid','slda','hopfield'):
            encoded,b,edges,setup = x,0,0,0.
        else:
            tcode += ta
            encoded = unit(a) if m=='dense' else winners(a,{'k16':16,'k256':256}.get(m,64),m=='amplitude')
        tcode += clock()-t
        hits,mem,tw,tr = learn(encoded,y,z,m,seed)
        size = header+b+mem
        assert size<=512*1024,(m,size)
        scores[m] = dict(hits=hits,bytes=size,edges=edges)
        costs[m] = dict(setup=setup,encode=tcode,fit=tw,read=tr)
    return dict(seed=seed,trace=trace,scores=scores), costs


def run(root,save,limit=48):
    for i,domain in enumerate(DOMAINS):
        data = dataset(root,domain)
        for j in range(limit):
            seed = 400001+997*j+100000*i
            file = save/f'{domain}-{seed}.json'
            if not file.exists():
                result,times = trial(data,seed)
                tmp = file.with_suffix('.tmp')
                tmp.write_text(json.dumps(dict(domain=domain,**result,times=times)),encoding='utf8')
                tmp.replace(file)
            if j%8==0 or j==limit-1:
                print(domain,j+1,flush=True)

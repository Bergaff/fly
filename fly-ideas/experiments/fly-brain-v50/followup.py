"""Fresh random streams to check whether adaptive width beats strong fixed widths."""
from run import DOMAINS, METHODS, seeds, dataset, stream, connect, ranking, evaluate, digest, Path, json
from analyze import contrast, metrics
import argparse
import numpy as np

NAMES = ('000','k64','h8','010','h32','h64','110')


def scores(cache):
    extra = {f'h{k}':(k,1,'reservoir') for k in (8,32,64)}
    assert not set(extra).intersection(METHODS)
    METHODS.update(extra)
    try:
        records = []
        graph,_ = connect('real',0)
        for d in DOMAINS:
            data = dataset(cache,d)
            for xseed in seeds(d,'balanced')[:32]:
                seed = xseed+2000000
                x,y,z,trace,base = stream(data,seed,'balanced')
                ranked,b = ranking(x,graph)
                values = {}
                for name in NAMES:
                    r,_ = evaluate(name,ranked,y,z,seed)
                    r['state'] += base+b
                    assert r['state']<=512*1024
                    values[name] = r
                records.append(dict(domain=d,seed=seed,flow=digest(trace),scores=values))
            print('extra',d,flush=True)
        return records
    finally:
        for name in extra:
            del METHODS[name]


def summarize(records):
    assert [r['seed'] for r in records]==[s+2000000 for d in DOMAINS for s in seeds(d,'balanced')[:32]]
    indices = np.random.default_rng(519000).integers(32,size=(5,10000,32))
    data = {m:[metrics(r['scores'][m]) for r in records] for m in NAMES}
    out = {}
    for key in ('final','loss'):
        v = {m:np.array([row[key] for row in values]).reshape(5,32) for m,values in data.items()}
        out[key] = dict(means={m:a.mean() for m,a in v.items()})
        for a,b in [('110','h64'),('110','h32'),('110','010'),('110','h8'),('010','000'),('h64','k64')]:
            out[key][a+'-'+b] = contrast(v[a]-v[b],indices)
    return out


def save(cache,dest):
    dest.mkdir(exist_ok=True,parents=True)
    records = scores(cache)
    result = summarize(records)
    for name,obj in [('followup',records),('followup-analysis',result)]:
        with (dest/(name+'.json')).open('x') as out:
            json.dump(obj,out,separators=(',',':'),allow_nan=False)
            out.write('\n')
    return result


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--cache',type=Path,default=Path('local-runs/cache'))
    p.add_argument('--dest',type=Path,default=Path('local-runs/followup'))
    a = p.parse_args()
    save(a.cache,a.dest)

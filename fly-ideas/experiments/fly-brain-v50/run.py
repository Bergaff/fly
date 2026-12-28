from inputs5 import DOMAINS, COUNTS, dataset, stream, seeds, connect, ranking, HERE, Path, json, hashlib
from memory import METHODS, evaluate
from time import perf_counter as clock
import argparse

def digest(data):
    return hashlib.sha256(json.dumps(data,separators=(',',':'),sort_keys=True).encode()).hexdigest()


def trial(data,name,mode,seed,real,record=False):
    t = clock()
    x,y,z,trace,base = stream(data,seed,mode)
    a,graph = ranking(x,real)
    common = clock()-t
    t = clock()
    rows,_ = connect('swap',seed)
    b,size = ranking(x,rows)
    assert graph==size
    timing = dict(common=common,rewireSetup=clock()-t)
    scores = {}
    example = {}
    for method in METHODS:
        t = clock()
        r,events = evaluate(method,b if method=='rewired' else a,y,z,seed,record and method=='111')
        timing[method] = clock()-t
        r['state'] += base+graph
        assert r['state']<=512*1024
        scores[method] = r
        if events:
            example = dict(events=events,trace=trace)
    return dict(domain=name,mode=mode,seed=seed,flow=digest(trace),scores=scores),timing,example


def run(cache,folder):
    folder.mkdir(exist_ok=True,parents=True)
    code = digest([(HERE/f).read_text(encoding='utf8') for f in ('inputs5.py','memory.py','run.py')])
    real,_ = connect('real',0)
    for name in DOMAINS:
        data = dataset(cache,name)
        for mode in COUNTS:
            for j,seed in enumerate(seeds(name,mode)):
                file = folder/f'{seed}.json'
                if file.exists():
                    item = json.loads(file.read_text())
                    if item['code']!=code or digest(item['row'])!=item['digest'] or item['row']['seed']!=seed:
                        raise ValueError(f'Incompatible checkpoint {file}')
                else:
                    row,times,example = trial(data,name,mode,seed,real,j==0)
                    item = dict(code=code,digest=digest(row),row=row,times=times,example=example)
                    temp = file.with_suffix('.tmp')
                    temp.write_text(json.dumps(item,separators=(',',':')))
                    temp.replace(file)
                if j%12==11:
                    print(name,mode,j+1,flush=True)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--cache',type=Path,default=Path('local-runs/cache'))
    p.add_argument('--folder',type=Path,default=Path('local-runs/first'))
    args = p.parse_args()
    run(args.cache,args.folder)

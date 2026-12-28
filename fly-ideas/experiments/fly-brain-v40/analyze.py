"""Recompute all scientific summaries from per-block integer hit counts."""
from study import DOMAINS, METHODS
import json
import csv
import argparse
from pathlib import Path
import numpy as np
from scipy.stats import t


def metrics(hits):
    steps = np.array([sum(r)/len(r) for r in hits])*100/64
    old = [(hits[j][j]-hits[-1][j])*100/64 for j in range(len(hits)-1)]
    return dict(final=steps[-1],average=steps.mean(),loss=np.mean(old))


def paired(d,seed,margin=2.):
    d = np.asarray(d,dtype=float)
    n = len(d)
    m,sd = d.mean(),d.std(ddof=1)
    se = sd/np.sqrt(n)
    def interval(q):
        h = t.ppf(q,n-1)*se
        return [m-h,m+h]
    if se:
        left,right = t.sf((m+margin)/se,n-1),t.cdf((m-margin)/se,n-1)
    else:
        left,right = float(m<=-margin),float(m>=margin)
    boot = np.random.default_rng(seed).choice(d,size=(10000,n)).mean(axis=1)
    return dict(mean=m,sd=sd,ci90=interval(.95),ci95=interval(.975),
                boot90=np.percentile(boot,[5,95]).tolist(),lower=left,upper=right,
                p=max(left,right),equivalent=bool(max(left,right)<.05),
                wins=int(sum(d>0)),differences=d.tolist())


def analyze(rows):
    assert len(rows)==144
    output = dict(domains={},contrasts=[])
    for i,domain in enumerate(DOMAINS):
        runs = [r for r in rows if r['domain']==domain]
        assert [r['seed'] for r in runs]==[400001+997*j+100000*i for j in range(48)]
        vectors = {}
        methods = output['domains'][domain] = {}
        for m in METHODS:
            raw = [r['scores'][m] for r in runs]
            for a in raw:
                assert a['bytes']<=512*1024
                assert len(a['hits'])==(3 if domain=='har' else 5)
                for j,block in enumerate(a['hits']):
                    assert len(block)==j+1 and all(0<=v<=64 for v in block)
            scores = [metrics(r['hits']) for r in raw]
            vectors[m] = np.array([r['final'] for r in scores])
            methods[m] = {k:np.mean([s[k] for s in scores]) for k in scores[0]}
            methods[m].update(sd=vectors[m].std(ddof=1),maxBytes=max(r['bytes'] for r in raw),
                              edges=np.mean([r['edges'] for r in raw]))
        for j,m in enumerate(('swap','free')):
            output['contrasts'].append(dict(domain=domain,control=m,
                **paired(vectors['real']-vectors[m],48100+i*2+j)))
    tests = output['contrasts']
    output['joint'] = {str(b):all(max(map(abs,r['ci90']))<b for r in tests) for b in (1,2,3)}
    output['overlap'] = np.mean([r['trace']['common']/20280 for r in rows])
    return output


def collect(folder):
    rows,times = [],[]
    for name in DOMAINS:
        for path in sorted(folder.glob(name+'-*.json')):
            r = json.loads(path.read_text())
            times.append(dict(domain=name,seed=r['seed'],methods=r.pop('times')))
            rows.append(r)
    return rows,times


def dump(path,obj):
    with path.open('x') as out:
        json.dump(obj,out,separators=(',',':'),allow_nan=False)
        out.write('\n')


def export(folder,dest,replica=None):
    rows,times = collect(folder)
    if replica:
        assert rows==collect(replica)[0], 'Run mismatch'
    summary = analyze(rows)
    dest.mkdir(exist_ok=True,parents=True)
    dump(dest/'runs.json',rows)
    dump(dest/'times.json',times)
    dump(dest/'analysis.json',summary)
    with (dest/'scores.csv').open('x',newline='') as f:
        writer = csv.writer(f,lineterminator='\n')
        writer.writerow(['dataset','method','final_pct','sd_pct','avg_pct','loss_pp','bytes_max','edges_mean'])
        for d,methods in summary['domains'].items():
            for m,s in methods.items():
                writer.writerow([d,m]+[round(s[k],6) for k in ('final','sd','average','loss','maxBytes','edges')])
    return summary


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--folder',type=Path,default=Path('local-runs/main'))
    p.add_argument('--replica',type=Path)
    p.add_argument('--dest',type=Path,default=Path('local-runs/results'))
    a = p.parse_args()
    print(export(a.folder,a.dest,a.replica)['joint'])

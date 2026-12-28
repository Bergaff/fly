"""Aggregate paired experiments, with equal weight for each dataset."""
from run import DOMAINS, COUNTS, seeds, METHODS, digest
from memory import KS, FACTORS
import numpy as np
from pathlib import Path
import json
import argparse
import csv


def metrics(r):
    hits = np.asarray(r['hits'][-1])
    blocks = len(r['hits'])
    old = [(sum(row[-2:])-hits[j*2:j*2+2].sum())*100/64 for j,row in enumerate(r['hits'][:-1])]
    widths = np.array(r['widths'])
    assert sum(widths)*2==r['updates']
    return dict(final=hits.mean()*100/32,loss=np.mean(old),latest=hits[-2:].mean()*100/32,
                second=hits[1::2].mean()*100/32,first=hits[::2].mean()*100/32,
                width=np.dot(widths,KS)/widths.sum(),switches=r['switches'],distinct=r['distinct'],
                rejected=r['rejected'],coverage=np.count_nonzero(r['kept'])*100./(blocks*2),
                secondSlots=sum(r['kept'][1::2]),state=r['state'],
                **{f'k{k}':float(v*100/widths.sum()) for k,v in zip(KS,widths)})


def contrast(delta,indices):
    samples = np.stack([d[i].mean(axis=1) for d,i in zip(delta,indices)])
    per = {k:dict(mean=v.mean(),ci=np.percentile(s,[2.5,97.5]).tolist(),
                  wins=int(sum(v>0)),ties=int(sum(v==0))) for k,v,s in zip(DOMAINS,delta,samples)}
    return dict(mean=delta.mean(),ci=np.percentile(samples.mean(axis=0),[2.5,97.5]).tolist(),domains=per)


def aggregate(rows):
    assert len(rows)==len(DOMAINS)*sum(COUNTS.values())
    result = {}
    rng = np.random.default_rng(518000)
    for mode,n in COUNTS.items():
        scores = {m:[] for m in METHODS}
        for domain in DOMAINS:
            sub = [r for r in rows if r['domain']==domain and r['mode']==mode]
            assert [r['seed'] for r in sub]==seeds(domain,mode)
            for m in METHODS:
                scores[m].append([metrics(r['scores'][m]) for r in sub])
        keys = scores['000'][0][0].keys()
        arrays = {m:{k:np.array([[v[k] for v in group] for group in groups]) for k in keys}
                  for m,groups in scores.items()}
        tables = {}
        for j,name in enumerate((*DOMAINS,'overall')):
            tables[name] = {m:{k:float((v[j] if j<len(DOMAINS) else v).mean()) for k,v in vectors.items()}
                            for m,vectors in arrays.items()}
        indices = rng.integers(n,size=(len(DOMAINS),10000,n))
        comparisons = {}
        pairs = [('primary','111','000'),('replay','000','current'),('similarity','111','random_drop'),
                 ('wiring','111','rewired'),('widthOnly','100','000'),('hardOnly','010','000'),
                 ('balanceOnly','001','000'),('widthFull','111','011'),('hardFull','111','101'),
                 ('balanceFull','111','110'),('against64','000','k64')]
        for title,a,b in pairs:
            comparisons[title] = {k:contrast(arrays[a][k]-arrays[b][k],indices)
                                  for k in ('final','loss','second','latest')}
        for index,name in enumerate(FACTORS):
            pairs = [(m[:index]+'1'+m[index+1:],m) for m in METHODS if len(m)==3 and m[index]=='0' and m.isdigit()]
            assert len(pairs)==4
            comparisons[name] = {k:contrast(np.mean([arrays[a][k]-arrays[b][k] for a,b in pairs],axis=0),indices)
                                 for k in ('final','loss','second','latest')}
        result[mode] = dict(tables=tables,effects=comparisons)
    main = result['balanced']['effects']['primary']
    diff = main['final']
    result['criteria'] = dict(gain=bool(diff['mean']>=2),interval=bool(diff['ci'][0]>0),
                              mfeat=bool(diff['domains']['mfeat']['mean']>0),
                              segment=bool(diff['domains']['segment']['mean']>0),
                              loss=bool(main['loss']['mean']<=1))
    result['pass'] = all(result['criteria'].values())
    return result


def collect(folder):
    rows,times,examples = [],[],{}
    for domain in DOMAINS:
        for mode in COUNTS:
            for j,seed in enumerate(seeds(domain,mode)):
                item = json.loads((folder/f'{seed}.json').read_text())
                r = item['row']
                assert digest(r)==item['digest'] and seed==r['seed']
                rows.append(r)
                times.append(item['times'])
                if j==0:
                    examples[domain+'_'+mode] = dict(seed=seed,**item['example'])
    return rows,times,examples


def write(folder,dest,replica=None):
    rows,times,examples = collect(folder)
    if replica:
        other,_,traces = collect(replica)
        if rows!=other or examples!=traces:
            raise ValueError('Replication mismatch')
    analysis = aggregate(rows)
    medians = {}
    for mode in COUNTS:
        medians[mode] = {}
        for d in (*DOMAINS,'overall'):
            sub = [t for t,r in zip(times,rows) if r['mode']==mode and (d=='overall' or r['domain']==d)]
            medians[mode][d] = {m:float(np.median([t[m] for t in sub])*1000) for m in times[0]}
    dest.mkdir(parents=True,exist_ok=True)
    for name,obj in [('runs',rows),('analysis',analysis),('examples',examples),('timings',times),('medians',medians)]:
        with (dest/(name+'.json')).open('x') as out:
            json.dump(obj,out,separators=(',',':'),allow_nan=False)
            out.write('\n')
    with (dest/'scores.csv').open('x',newline='') as out:
        w = csv.writer(out,lineterminator='\n')
        w.writerow(['mode','dataset','method',*metrics(rows[0]['scores']['000']).keys(),'median_ms'])
        for mode in COUNTS:
            for d,table in analysis[mode]['tables'].items():
                for m,r in table.items():
                    w.writerow([mode,d,m]+[round(v,6) for v in (*r.values(),medians[mode][d][m])])
    return analysis


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--folder',type=Path,default=Path('local-runs/first'))
    p.add_argument('--replica',type=Path)
    p.add_argument('--dest',type=Path,default=Path('local-runs/report'))
    a = p.parse_args()
    print(write(a.folder,a.dest,a.replica)['criteria'])

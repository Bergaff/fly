"""Statistics computed from integer hits. One paired difference per stream."""
from inputs6 import DOMAINS, COUNTS, seeds, np, Path, json
from study6 import METHODS
from run import signature, checkpoint
import argparse
import csv
import gzip

PAIRS = [('sleep','instant'),('locked','instant'),('sleep','locked'),
         ('short','instant'),('mixed','instant'),('sleep_uniform','instant_uniform'),
         ('sleep_rise','instant_rise'),('sleep_rise','sleep'),('instant_rise','instant'),
         ('sleep','sleep_uniform'),('instant','instant_uniform'),('swap_sleep','swap_instant'),
         ('sleep','swap_sleep'),('instant','swap_instant'),('instant','twice')]


def pct(values):
    return sum(values)*100/(32*len(values))


def metrics(r):
    stages = r['stages']
    assert all(len(s[j])==2*(i+1) and all(0<=a<=32 for a in s[j])
               for i,s in enumerate(stages) for j in range(3))
    last = stages[-1][2]
    # Compare identical classes on both sides of each temporal boundary.
    before,half,after = [np.mean([pct(s[j][:-2]) for s in stages[1:]]) for j in range(3)]
    prior = np.mean([pct(s[2]) for s in stages[:-1]])
    new_pre = np.mean([pct(s[0][-2:]) for s in stages])
    new_after = np.mean([pct(s[2][-2:]) for s in stages])
    loss = np.mean([pct(s[2][-2:])-pct(last[2*i:2*i+2]) for i,s in enumerate(stages[:-1])])
    return dict(final=pct(last),old=pct(last[:-2]),latest=pct(last[-2:]),second=pct(last[1::2]),
                first=pct(last[::2]),loss=loss,stageMean=np.mean([pct(s[2]) for s in stages]),
                prior=prior,oldPre=before,oldHalf=half,oldPost=after,restored=after-before,
                retained=before-prior,newPre=new_pre,newPost=new_after,newChange=new_after-new_pre,
                carry=after-prior,oldShare=100*sum(s[3] for s in stages[1:])/(r['updates']/2*(1-1/len(stages))),
                distinct=r['distinct'],state=r['state'],updates=r['updates'],reads=r['reads'])


def paired(delta,indices):
    samples = np.stack([d[i].mean(axis=1) for d,i in zip(delta,indices)])
    per = {k:dict(mean=v.mean(),ci=np.percentile(s,[2.5,97.5]).tolist(),
                  wins=int(sum(v>0)),ties=int(sum(v==0))) for k,v,s in zip(DOMAINS,delta,samples)}
    return dict(mean=delta.mean(),ci=np.percentile(samples.mean(axis=0),[2.5,97.5]).tolist(),domains=per)


def analysis(rows):
    assert len(rows)==len(DOMAINS)*sum(COUNTS.values())
    result = {}
    rng = np.random.default_rng(618000)
    for mode,n in COUNTS.items():
        scores = {m:[] for m in METHODS}
        for domain in DOMAINS:
            sub = [r for r in rows if r['domain']==domain and r['mode']==mode]
            assert [r['seed'] for r in sub]==seeds(domain,mode)
            for m in METHODS:
                scores[m].append([metrics(r['scores'][m]) for r in sub])
        keys = scores['instant'][0][0].keys()
        arrays = {m:{k:np.array([[v[k] for v in group] for group in groups]) for k in keys}
                  for m,groups in scores.items()}
        tables = {}
        for j,name in enumerate((*DOMAINS,'overall')):
            tables[name] = {m:{k:float((v[j] if j<len(DOMAINS) else v).mean()) for k,v in vectors.items()}
                            for m,vectors in arrays.items()}
        indices = rng.integers(n,size=(len(DOMAINS),10000,n))
        comparisons = {}
        for a,b in PAIRS:
            comparisons[a+'-'+b] = {k:paired(arrays[a][k]-arrays[b][k],indices)
                                    for k in ('final','old','latest','loss','second')}
        phases = {k:paired(arrays['sleep'][k],indices) for k in ('restored','retained','newChange','carry')}
        result[mode] = dict(tables=tables,effects=comparisons,phases=phases)
    main = result['balanced']['effects']['sleep-instant']
    diff = main['final']
    result['criteria'] = dict(gain=bool(diff['mean']>=2),interval=bool(diff['ci'][0]>0),
                              isolet=bool(diff['domains']['isolet']['mean']>0),
                              latest=bool(main['latest']['mean']>=-1))
    result['pass'] = all(result['criteria'].values())
    return result


def collect(folder):
    sig = signature()
    rows,times,examples = [],[],{}
    for domain in DOMAINS:
        for mode in COUNTS:
            for j,seed in enumerate(seeds(domain,mode)):
                item = checkpoint(folder/f'{seed}.json',sig)
                r = item['data']
                assert seed==r['seed'] and r['domain']==domain and r['mode']==mode
                rows.append(r)
                times.append(item['times'])
                if j==0:
                    examples[domain+'_'+mode] = item['example']
    return rows,times,examples


def write(folder,dest,replica=None):
    rows,times,examples = collect(folder)
    if replica:
        other,_,traces = collect(replica)
        if rows!=other or examples!=traces:
            raise ValueError('Replication mismatch')
    result = analysis(rows)
    medians = {}
    for mode in COUNTS:
        medians[mode] = {}
        for d in (*DOMAINS,'overall'):
            sub = [t for t,r in zip(times,rows) if r['mode']==mode and (d=='overall' or r['domain']==d)]
            medians[mode][d] = {m:float(np.median([t[m] for t in sub])*1000) for m in times[0]}
    dest.mkdir(parents=True,exist_ok=True)
    for name,obj in [('runs',rows),('analysis',result),('examples',examples),('timings',times),('medians',medians)]:
        raw = (json.dumps(obj,separators=(',',':'),allow_nan=False)+'\n').encode()
        compress = name in ('runs','timings')
        with (dest/(name+'.json'+('.gz' if compress else ''))).open('xb') as out:
            out.write(gzip.compress(raw,mtime=0) if compress else raw)
    with (dest/'scores.csv').open('x',newline='') as out:
        w = csv.writer(out,lineterminator='\n')
        w.writerow(['mode','dataset','method',*metrics(rows[0]['scores']['instant']).keys(),'median_ms'])
        for mode in COUNTS:
            for d,table in result[mode]['tables'].items():
                for m,r in table.items():
                    w.writerow([mode,d,m]+[round(v,6) for v in (*r.values(),medians[mode][d][m])])
    return result


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--folder',type=Path,default=Path('local-runs/first'))
    p.add_argument('--replica',type=Path)
    p.add_argument('--dest',type=Path,default=Path('local-runs/report'))
    a = p.parse_args()
    print(write(a.folder,a.dest,a.replica)['criteria'])

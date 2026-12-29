"""Recompute the main comparisons, budgets and paired means without third-party packages."""
import gzip
import json
import hashlib
from pathlib import Path
from statistics import mean

HERE = Path(__file__).resolve().parent
DOMAINS = ('pen','letter','har','mfeat','segment','isolet')


def read(name,root=HERE):
    file = root/(name+'.json')
    return json.loads(file.read_bytes() if file.exists() else gzip.decompress((root/(file.name+'.gz')).read_bytes()))


def require(cond,reason):
    if not cond:
        raise ValueError(reason)


def close(x,y):
    require(abs(x-y)<1e-7,(x,y))


def digest(v):
    return hashlib.sha256(json.dumps(v,sort_keys=True,separators=(',',':')).encode()).hexdigest()


def validate(rows,summary,examples):
    require(len(rows)==432 and len({r['seed'] for r in rows})==432,'incomplete series')
    require(len(examples)==12,'incomplete traces')
    for r in rows:
        mode = r['mode']
        block = 40 if mode=='balanced' else 32
        steps = 3 if r['domain'] in ('har','segment') else 5
        n = steps*block
        v = r['scores']
        require(len(v)==12 and len({a['state'] for a in v.values()})==1,'different state budgets')
        require(v['instant']['trace']==v['locked']['trace'],'identity control')
        for m,a in v.items():
            require(a['state']<=524288 and a['updates']==2*n,'budget')
            require(a['reads']==(0 if m in ('twice','locked') else 8*n-35),'candidate reads')
            require(len(a['stages'])==steps and 0<a['distinct']<=n,'step count')
            for i,(before,mid,after,old,distinct) in enumerate(a['stages']):
                for stage in (before,mid,after):
                    require(len(stage)==(i+1)*2 and all(0<=c<=32 for c in stage),'class counts')
                require(0<=old<=block and 0<distinct<=block and (i or not old),'exposure')
                if 'instant' in m or m=='twice':
                    require(before==mid==after,'unplanned pause')
        demo = examples[r['domain']+'_'+mode]
        if demo['seed']==r['seed']:
            require(digest(demo['trace'])==r['flow'],'stream hash')
            for m,a in v.items():
                ids = demo[m]
                require(len(ids)==n and digest(ids)==a['trace'],'trace hash')
                for i,s in enumerate(a['stages']):
                    part = ids[block*i:block*(i+1)]
                    require(min(part)>=0 and max(part)<block*(i+1),'future sample')
                    require(sum(x<block*i for x in part)==s[3] and len(set(part))==s[4],'trace counts')
    for mode,num in [('balanced',48),('skew',24)]:
        tables = summary[mode]['tables']
        for d in (*DOMAINS,'overall'):
            sub = [r for r in rows if r['mode']==mode and (d=='overall' or r['domain']==d)]
            require(len(sub)==num*(6 if d=='overall' else 1),'sample size')
            for m,v in tables[d].items():
                s = [r['scores'][m]['stages'] for r in sub]
                for key,part in [('final',slice(None)),('latest',slice(-2,None)),('old',slice(None,-2)),('second',slice(1,None,2))]:
                    close(v[key],mean(mean(g[-1][2][part])*100/32 for g in s))
                recovery = mean(mean((mean(step[2][:-2])-mean(step[0][:-2]))*100/32 for step in g[1:]) for g in s)
                close(v['restored'],recovery)
            for pair,tests in summary[mode]['effects'].items():
                a,b = pair.split('-')
                for metric,test in tests.items():
                    value = test if d=='overall' else test['domains'][d]
                    close(value['mean'],tables[d][a][metric]-tables[d][b][metric])
    main = summary['balanced']['effects']['sleep-instant']
    diff = main['final']
    decision = (diff['mean']>=2 and diff['ci'][0]>0 and diff['domains']['isolet']['mean']>0
                and main['latest']['mean']>=-1)
    require(decision==summary['pass'],'decision')


if __name__=='__main__':
    for name,digest_expected in read('checksums').items():
        raw = (HERE/name).read_bytes()
        if not name.endswith(('.pdf','.gz')):
            raw = raw.replace(b'\r\n',b'\n')
        require(hashlib.sha256(raw).hexdigest()==digest_expected,name)
    validate(read('runs'),read('analysis'),read('examples'))
    print('OK: 432 streams, 5184 model runs, 12 example traces.')

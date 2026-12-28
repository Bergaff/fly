"""Recompute headline scores and trace invariants without network access or packages."""
import hashlib
import json
from pathlib import Path
from statistics import mean

HERE = Path(__file__).resolve().parent


def read(name):
    return json.loads((HERE/(name+'.json')).read_text(encoding='utf8'))


def check(ok,why):
    if not ok:
        raise ValueError(why)


def close(x,y):
    check(abs(x-y)<1e-8,(x,y))


def scores(row):
    h = row['hits']
    check(all(len(a)==2*(i+1) and all(0<=v<=32 for v in a) for i,a in enumerate(h)),'malformed hit count')
    return dict(final=mean(h[-1])*100/32,second=mean(h[-1][1::2])*100/32,
                loss=mean((sum(pair[-2:])-sum(h[-1][2*i:2*i+2]))*100/64 for i,pair in enumerate(h[:-1])))


def verify():
    for name,digest in read('checksums').items():
        raw = (HERE/name).read_bytes()
        if not name.endswith('.pdf'):
            raw = raw.replace(b'\r\n',b'\n')
        check(hashlib.sha256(raw).hexdigest()==digest,name)
    main,extra = read('runs'),read('followup')
    check(len(main)==360 and len(extra)==160,'run count')
    check(len({r['seed'] for r in main+extra})==520,'duplicate seed')
    for r in main+extra:
        check(len(r['scores'])==(15 if 'mode' in r else 7),'method count')
        check(len({v['state'] for v in r['scores'].values()})==1,'storage mismatch')
        for k,v in r['scores'].items():
            counts = 40 if r.get('mode')!='skew' else 32
            n = counts*len(v['hits'])
            check(v['state']<=524288 and v['updates']==2*n and sum(v['widths'])==n,'budget')
            check(sum(v['kept'])==(0 if k=='current' else 32),'slots')
    for mode,num in [('balanced',48),('skew',24)]:
        summary = read('analysis')[mode]
        for domain,table in summary['tables'].items():
            rows = [r for r in main if r['mode']==mode and (r['domain']==domain or domain=='overall')]
            check(len(rows)==(5 if domain=='overall' else 1)*num,'stream count')
            for m,result in table.items():
                values = [scores(r['scores'][m]) for r in rows]
                for key in ('final','second','loss'):
                    close(result[key],mean(v[key] for v in values))
        for key in ('final','second','loss'):
            t = summary['tables']['overall']
            close(t['111'][key]-t['000'][key],summary['effects']['primary'][key]['mean'])
    for key in ('final','loss'):
        for m,v in read('followup-analysis')[key]['means'].items():
            close(v,mean(scores(r['scores'][m])[key] for r in extra))
    for example in read('examples').values():
        saved = set()
        k = 16
        for i,(_,now,repeat,drop,k_next) in enumerate(example['events']):
            check(k==now and k in (8,16,32,64),'width')
            check(repeat in saved if i else repeat is None,'invalid replay')
            saved.add(i)
            if drop is not None:
                saved.remove(drop)
            check(len(saved)==min(i+1,32),'trace')
            k = k_next
    print('OK: 520 streams, 6520 model runs, 10 replay traces.')


if __name__=='__main__':
    verify()

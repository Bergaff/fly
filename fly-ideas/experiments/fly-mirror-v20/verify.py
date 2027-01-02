"""Offline cross-checks from saved per-fly and per-run records. No packages."""
import csv
import gzip
import json
from pathlib import Path
from statistics import mean
import sys
import hashlib

BASE=Path(__file__).resolve().parent
IDS=[22356,800859,800892]
FOCUS=IDS+[10365,513499]


def read(name,root=BASE):
    data=(root/name).read_bytes()
    if name.endswith('.gz'):
        data=gzip.decompress(data)
    if name.endswith('.csv'):
        return list(csv.reader(data.decode().splitlines()))[1:]
    return json.loads(data)


def better(x,y):
    return x>=2 and x>y and 2*x>=3*y


def check(root=BASE):
    data=read('runs.json.gz',root)
    assert len(data)==257 and data[0]['index']==-1
    assert [(r['index'],r['sign']) for r in data[1:]]==[(i,s) for i in range(128) for s in (-1,1)]
    for r in data:
        v=r['visits']
        assert len(v)==12 and all(0<=a<=8000000 or a< -8000000 for a in v)
        assert ('joint' in r)==(min(v)>=0)
        n=r['stimuli']
        assert n[0]==n[5]==n[6] and n[9]==n[10]==2*n[7]==2*n[11]
        d=r['dPR1']
        if min(v[7:])>=0:
            assert r['motor']==(d[9]>=3 and d[9]>max(d[7],d[8],d[10]))
            assert r['simple']==(d[9]>d[7])
        if min(v[:7])>=0:
            l=r['pC2l']
            e=lambda j:abs(l[j]/l[0]-[.57,.17,.24,.60,.31][j]/.57)
            assert r['hearing']==(l[0]>=5 and e(1)+e(2)<=.60 and e(3)+e(4)<=.70)
        for h in r.get('joint',[]):
            c=h['counts']
            assert better(c[0],max(c[1:7])) and better(c[9],max(c[7],c[8],c[10]))
            assert h['alternate']==better(c[11],max(c[7:9]))
    for sign in (-1,1):
        a=[r for r in data[1:] if r['sign']==sign]
        print('sign, complete, hearing, motor, joint cells:',sign,sum('joint' in r for r in a),
              sum(r.get('hearing',0) for r in a),sum(r.get('motor',0) for r in a),
              [h['id'] for r in a for h in r.get('joint',[])])
    # Even perfect rescue of aborted rows cannot supply the required 30
    # hearing-qualified points with inhibitory glutamate.
    upper=sum(r.get('hearing',r['pC2l'][0] is None or r['pC2l'][0]>=5)
              for r in data[1:] if r['sign']==-1)
    assert upper==6
    f=read('follow-full.json',root)
    partial=read('follow.json',root)
    for k in ('21','42'):
        a=f[k]
        source=data[1+2*int(k)]
        assert a['motor'][int(k=='42')][:5]==source['joint'][0]['counts'][7:]
        for small,big in zip(partial[k]['redraws'],a['redraws'],strict=True):
            assert small['seed']==big['seed']
            if 'counts' in small:
                assert small==big
        assert len(a['redraws'])==64
        valid=[r for r in a['redraws'] if 'counts' in r]
        assert len(valid)==sum(min(r['visits'])>=0 for r in a['redraws'])
        print('follow, complete, hearing hits:',k,len(valid),
              [sum(better(c[0],max(c[1:])) for c in [r['counts'][j] for r in valid]) for j in (0,1)])
    normal=read('playback.json',root)
    extended=read('extended.json',root)
    complete={**extended,**read('resolved.json',root)}
    extra={str(i):read(f'fly{i}.json',root) for i in [1,3,4,5,9]}
    for name,p in [('normal',normal),('extended',extended),('complete',complete),('extra',extra)]:
        for i,v in p.items():
            ok=[r for r in v['trials'] if min(r['visits'])>=0]
            n=len(ok)
            assert n==v['complete'] and len(v['trials'])<=36
            if name in ('complete','extra'):
                assert 0<n==len(v['trials'])
            if name!='extra':
                assert len(v['trials'])==34
            for r in v['trials']:
                assert all(288<=w[1]<=2880 for w in r['windows'])
            assert (v['joint'] is None)==(n==0)
            previous=extended[i] if name=='complete' else normal[i] if name!='extra' else v
            for x,y in zip(previous['trials'],v['trials'],strict=True):
                assert x['windows']==y['windows']
                if 'focus' in x:
                    assert x==y
            for j,total in enumerate(v['totals']):
                assert total==[sum(r['focus'][j][l] for r in ok) for l in range(4)]
            for h in v['joint'] or []:
                c=h['counts']
                m=h['motor']
                assert c[0]>=2*n and better(c[0],max(c[1:3]))
                assert better(m[2],max(m[0],m[1],m[3]))
                assert h['alternate']==better(m[4],max(m[:2]))
            if name=='extra' or (name=='complete' and i=='42'):
                # 513499 passes both the motor contrast and alternation at point 42.
                c=v['totals'][4]
                hits=[h for h in v['joint'] if h['id']==513499]
                assert bool(hits)==(c[0]>=2*n and better(c[0],max(c[1:3])))
                if hits:
                    assert hits[0]['counts']==c and hits[0]['alternate']
            print(name,i,n,[(h['id'],h['alternate']) for h in v['joint'] or []] if n else 'NA')
    flies=read('flies.csv',root)
    for name,stats in read('physiology.json',root).items():
        a=[r for r in flies if r[0]==name]
        assert len(a)==len(set(r[1] for r in a))==stats['flies']
        assert sum(int(r[2]) for r in a)==stats['rois']
        for k in (0,1):
            assert abs(mean(float(r[k+3]) for r in a)-stats['mean'][k])<1e-10
    a=read('hearing.csv',root)
    assert len(a)==len(set(tuple(r[:2]) for r in a))==100
    print('MAE:',[round(mean(abs(float(r[k])-float(r[2])) for r in a),5) for k in (3,4,5,6,8)])
    print('OK')


if __name__=='__main__':
    if not __debug__:
        sys.exit('Do not disable assertions')
    if len(sys.argv)==1:
        for name,value in read('checksums.json').items():
            b=(BASE/name).read_bytes()
            if not name.endswith('.gz'):
                b=b.replace(b'\r\n',b'\n')
            assert hashlib.sha256(b).hexdigest()==value,name
    check(Path(sys.argv[1]) if len(sys.argv)>1 else BASE)

"""Diagnostic paired sweep on the unmodified MaleCNS v1.0 LIF model."""
import sys
import json
import gzip
from pathlib import Path
import numpy as np
from scipy.stats import qmc

ROOT = Path(__file__).resolve().parent
OLD = ROOT.parent / 'male-song'
sys.path.insert(0,str(OLD))
from sweep import stimuli, design, SEED, signature, simulate
from analyze import fit, select

IDS = [22356,800859,800892]
ORDER = ['36','16','76','56','96','irregular','spread','S','turn','P','double','alternate']
CAP = 8_000_000


def trainset(g, trains, period):
    # Desynchronise the auditory input. Keep the count for every afferent.
    source, _ = trains[0]
    rng = np.random.default_rng(720040)
    spread = []
    for i in np.unique(source):
        n = int(np.sum(source==i))
        spread.extend((int((k+rng.random())*288/n),i) for k in range(n))
    spread.sort()
    t,s = zip(*spread)
    source2 = np.array(s,dtype=source.dtype)
    assert np.array_equal(np.sort(source),np.sort(source2))
    start = np.arange(0,288,period)
    ip,mp = g['pIP10'],g['pMP2']
    pulse = np.tile(np.r_[ip,mp],len(start)),np.repeat(start,4)
    double = np.tile(ip,2*len(start)),np.repeat(np.c_[start,start+period//2].ravel(),2)
    alt = np.concatenate([ip if j%2==0 else mp for j in range(len(start))]),np.repeat(start,2)
    assert len(pulse[0])==len(double[0])==2*len(alt[0])==2*len(trains[6][0])
    return trains[:6]+[(source2,np.array(t))]+trains[6:]+[pulse,double,alt]


def better(x,y):
    return (x>=2)&(x>y)&(2*x>=3*y)


def setup(folder):
    signature(folder)
    meta = json.loads((folder/'graph.json').read_text())
    assert meta == json.loads((OLD/'graph.json').read_text())
    g = dict(np.load(folder/'graph.npz'))
    g['pMP2'] = np.flatnonzero(g['types']=='pMP2').astype('i4')
    assert list(g['nodes'][g['pMP2']])==[10765,10930]
    return g


def record(g, params, trains, old=False):
    blocked = np.zeros(len(g['nodes']),bool)
    for k in ('aPN1','pIP10','DNa02') if old else ('aPN1','pIP10','DNa02','pMP2'):
        blocked[g[k]]=True
    inputs = (g['ptr'],g['targets'],g['weight'],g['sign'])
    counts,visits = [],[]
    for j,(drive,t) in enumerate(trains):
        if j==(6 if old else 7):
            blocked[g['vPN1']]=True
        assert np.all(np.diff(t)>=0) and max(t)<348 and np.all(blocked[drive])
        c,v = simulate(*inputs,drive,t,blocked,348,*params)
        counts.append(c)
        visits.append(int(v))
    blocked[g['dPR1']]=True
    return np.stack(counts,axis=1),visits,~blocked


def replicate(g):
    idx=1810
    point=design()[idx]
    params,trains,period=stimuli(g,point,SEED+1+idx)
    _,audio,_=stimuli(g,point,SEED+1+idx+69*4096)
    trains[:6]=audio[:6]
    c,vis,ok=record(g,params,trains,True)
    result=json.loads((ROOT.parent/'song-hearing/recurrence.json').read_text())
    assert min(vis)>=0 and ok.sum()==result['eligible']
    assert list(g['nodes'][select(c)[1]&ok])==IDS
    assert c[np.searchsorted(g['nodes'],IDS)].tolist()==[r['spikes'] for r in result['matched'][0]['hits']]
    return params,trains,period


def test_point(g,idx,params,trains,period,sign):
    params=(*params[:3],sign,*params[4:6],CAP,params[7])
    batch=trainset(g,trains,period)
    c,vis,ok=record(g,params,batch)
    assert ok.sum()==164551
    d=c[g['dPR1']].sum(axis=0)
    lj=c[g['pC2l']].sum(axis=0)
    motor_ok=min(vis[7:])>=0
    hear_ok=min(vis[:7])>=0
    def clean(a):
        return [int(x) if v>=0 else None for x,v in zip(a,vis)]
    r=dict(index=idx,sign=sign,period=period,visits=vis,
           stimuli=[len(s) for s,t in batch],dPR1=clean(d),pC2l=clean(lj),
           focus={str(i):clean(c[np.searchsorted(g['nodes'],i)]) for i in IDS})
    if motor_ok:
        r['motor']=bool(d[9]>=3 and d[9]>max(d[7],d[8],d[10]))
        r['simple']=bool(d[9]>d[7])
        m=ok & better(c[:,9],c[:,[7,8,10]].max(axis=1))
        alt=m & better(c[:,11],c[:,7:9].max(axis=1))
        r['motorHits']=int(m.sum())
        r['altHits']=int(alt.sum())
    if hear_ok:
        a,b=fit(lj)
        r['hearing']=bool(lj[0]>=5 and a<=.30 and b<=.35)
        h=ok & better(c[:,0],c[:,1:7].max(axis=1))
        r['hearHits']=int(h.sum())
    if motor_ok and hear_ok:
        r['joint']=[dict(id=int(g['nodes'][j]),type=str(g['types'][j]),counts=c[j].tolist(),
                         alternate=bool(alt[j])) for j in np.flatnonzero(h&m)]
    return r


def run(folder,out):
    g=setup(folder)
    params,trains,period=replicate(g)
    rows=[test_point(g,-1,params,trains,period,params[3])]
    print('repeat 69 verified',rows[0]['dPR1'],rows[0]['focus'],flush=True)
    for i,p in enumerate(qmc.Sobol(10,scramble=True,seed=720041).random_base2(7)):
        args=stimuli(g,p,720042+i)
        for sign in (-1,1):
            rows.append(test_point(g,i,*args,sign))
        if (i+1)%16==0:
            print(i+1,flush=True)
    raw=json.dumps(rows,separators=(',',':'),allow_nan=False).encode()
    with out.open('xb') as f:
        f.write(gzip.compress(raw,mtime=0))


if __name__=='__main__':
    run(Path(sys.argv[1]),Path(sys.argv[2]))

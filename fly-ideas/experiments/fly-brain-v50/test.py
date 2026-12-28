from run import *
from memory import Online, CAP, KS, np
from analyze import aggregate
from build import render
from followup import summarize

def load(name):
    return json.loads((HERE/(name+'.json')).read_text())

def unit_tests():
    ids = np.arange(64,dtype=np.uint16)
    a = Online('111',6,42)
    assert a.k==16
    for i in range(120):
        past = a.k
        rank = ids+i*3
        k,replay,slot = a.step(rank,i%6)
        assert k==past and (replay is None)==(i==0)
        weights,losses = a.w.copy(),a.loss.copy()
        a.predict(np.stack([rank,ids]))
        assert np.array_equal(a.w,weights) and np.array_equal(a.loss,losses)
        assert np.all(a.idx[:a.used,:8]<3715)
        assert a.used==min(i+1,CAP)
    assert a.updates==240 and a.k in KS
    assert a.state_bytes<512*1024
    reference=Online('000',6,42)
    for i in range(60):
        k,_,_=reference.step(ids,i%6)
        assert k==16
    assert reference.k==16
    assert len(METHODS)==15

if __name__=='__main__':
    import sys
    unit_tests()
    rows=load('runs')
    assert aggregate(rows)==load('analysis')
    assert summarize(load('followup'))==load('followup-analysis')
    assert render()==(HERE/'brain.html').read_text(encoding='utf8')
    if len(sys.argv)>1:
        real,_=connect('real',0)
        for name in DOMAINS:
            data=dataset(Path(sys.argv[1]),name)
            assert set(map(tuple,data[0][0])).isdisjoint(set(map(tuple,data[1][0])))
            for mode in COUNTS:
                seed=seeds(name,mode)[0]
                r,_,example=trial(data,name,mode,seed,real,True)
                assert r==next(v for v in rows if v['seed']==seed)
                assert example['events']==load('examples')[name+'_'+mode]['events']
    print('OK')

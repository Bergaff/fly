"""Model and artifact checks. Provide a cache path for UCI integration tests."""
from inputs6 import np, OLD, DOMAINS, COUNTS, seeds, dataset, stream, connect, ranking, Path
from study6 import evaluate, Learner
from verify import read, validate
from analyze6 import analysis
from build import render
from wiring import interaction
import importlib.util
import sys


def test_update():
    learner = Learner(4,77)
    code = np.arange(64,dtype=np.uint16)
    post = learner.update(code,1)
    assert post==.25
    pred = learner.w[code].sum(axis=0)/8
    assert np.array_equal(pred,[0,.5,0,0])
    learner.seen[1] = True
    copy = learner.w.copy()
    learner.predict(code[None,:])
    assert np.array_equal(learner.w,copy)
    # Construct two memories where higher absolute error and greater drift disagree.
    for policy,expected in [('rise',1),('hard',0)]:
        m = Learner(4,102)
        m.store(0,code,0,1.0)
        m.store(1,code+64,1,.05)
        m.w[code+64,1] = .0625
        assert m.replay(2,policy)==expected


def test_legacy(cache):
    spec = importlib.util.spec_from_file_location('v5_memory',OLD/'memory.py')
    old = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(old)
    old.METHODS['h64'] = (64,1,'reservoir')
    graph = connect('real',0)[0]
    records = {r['seed']:r for r in read('runs')}
    journal = read('examples')
    for d in DOMAINS:
        data = dataset(cache,d)
        assert set(map(tuple,data[0][0])).isdisjoint(set(map(tuple,data[1][0])))
        for mode in COUNTS:
            seed = seeds(d,mode)[0]
            x,y,z,trace,base = stream(data,seed,mode)
            a,size = ranking(x,graph)
            demo = journal[d+'_'+mode]
            assert trace==demo['trace']
            for prev,new in [('h64','instant'),('k64','instant_uniform')]:
                ref,_ = old.evaluate(prev,a,y,z,seed)
                r,chosen = evaluate(new,a,y,z,seed)
                assert [s[2] for s in r['stages']]==ref['hits']
                assert r['distinct']==ref['distinct'] and chosen==demo[new]
            for new in ('instant','locked','mixed','short','sleep','sleep_rise'):
                tape = demo['instant'] if new=='locked' else None
                r,chosen = evaluate(new,a,y,z,seed,tape)
                r['state'] += base+size
                assert r==records[seed]['scores'][new] and chosen==demo[new]
                # All test predictions may change, all replay choices must stay fixed.
                altered = a.copy()
                altered[len(y):] = altered[len(y):][::-1]
                changed,ids = evaluate(new,altered,y,z[::-1].copy(),seed,tape)
                assert ids==chosen and r['trace']==changed['trace']
        print('checked',d,flush=True)


if __name__=='__main__':
    test_update()
    rows = read('runs')
    validate(rows,read('analysis'),read('examples'))
    assert analysis(rows)==read('analysis')
    assert interaction(rows)==read('wiring')
    assert render()==Path('brain.html').read_text(encoding='utf8')
    if len(sys.argv)>1:
        test_legacy(Path(sys.argv[1]))
    print('OK')

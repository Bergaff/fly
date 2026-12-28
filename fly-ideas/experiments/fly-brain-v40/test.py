from study import connect, winners, activation, stream, learn, projection, unit, dataset, trial
from inputs import graph, pairs, norm
from analyze import analyze, paired
from extension import analyze_cross
from verify import read
from build import render
from pathlib import Path
import numpy as np
import sys

assert render()==Path('brain.html').read_text(encoding='utf8')
assert paired([0]*48,42)['equivalent']
assert not paired([2.0]*48,42)['equivalent']
assert analyze(read('runs'))==read('analysis')
assert analyze_cross(read('extra'))==read('extra-analysis')
a = np.zeros((2,100),dtype='f4')
assert np.all(winners(a)[:,:64]==0.125)
orig,_ = connect('real',123)
swap,n = connect('swap',123)
assert len(orig)==3715 and sum(map(len,orig))==20280 and n>0
assert all(len(u)==len(set(v)) for u,v in zip(orig,swap))
assert np.array_equal(np.bincount(np.concatenate(orig)),np.bincount(np.concatenate(swap)))
assert all(len(set(v))==6 for v in connect('free',123)[0])
assert len(graph())==2
if len(sys.argv)>1:
    root = Path(sys.argv[1])
    examples = pairs(root)
    assert len({norm(r[k]) for g in examples.values() for r in g for k in ('text_1','text_2')})==512
    for i,name in enumerate(('pen','letter','har')):
        data = dataset(root,name)
        (x,y,_),(q,z,_) = data
        assert set(map(tuple,x)).isdisjoint(set(map(tuple,q)))
        seed = 400001+100000*i
        row = read('runs')[i*48]
        result,_ = trial(data,seed)
        assert dict(domain=name,**result)==row
        raw,center,labels,targets,trace = stream(data,seed)
        matrix = unit((raw-center) @ projection(raw.shape[1],seed).astype('f4'))
        code = winners(activation(matrix,orig)[0])
        recovered = np.zeros_like(code)
        recovered[code!=0] = 0.125
        assert np.array_equal(code,recovered)
        # Dense replay gives the same count matrix as the packed format.
        assert learn(code,labels,targets,'replay',seed)[0]==row['scores']['fly_replay']['hits']
print('OK')

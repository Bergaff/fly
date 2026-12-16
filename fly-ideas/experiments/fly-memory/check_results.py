"""Audit saved run coverage and derive aggregate scores without retraining."""
from pathlib import Path
import json
from statistics import mean

HERE=Path(__file__).resolve().parent


def read(name):
    return json.loads((HERE/(name+'.json')).read_text())


def groups(d,seeds,kinds):
    rows=d['runs']
    keys=[(r['seed'],r['kind']) for r in rows]
    assert len(set(keys))==len(keys) and set(keys)=={(s,k) for s in seeds for k in kinds}
    return {k:[r for r in rows if r['kind']==k] for k in kinds}


def check():
    seeds=(17,43,91)
    for name in ('memory','stress'):
        d=read(name)
        assert d['V']==(7000 if name=='memory' else 256)
        tab=groups(d,seeds if name=='memory' else (131,149,199),
                   ['fly','shuffle','uniform','dictionary'])
        for k,runs in tab.items():
            for r in runs:
                assert r['after']==r['replaced']+r['kept']
                assert r['after']+r['missAfter']<=r['n']==100000
                assert r['replaced']+r['stale']<=r['count']==10000
                assert r['falseAlarm']<=r['empty']==10000
                if k=='dictionary':
                    assert r['after']==r['before']==r['n'] and not r['falseAlarm']
            print(name,k,'after',sum(r['after'] for r in runs),
                  'of 300000, false alarms',sum(r['falseAlarm'] for r in runs),'of 30000')
    kinds=['fly','shuffle','transformer','gru']
    models=groups(read('language'),seeds,kinds)
    params=[]
    for k,runs in models.items():
        assert all(r['steps']==384 for r in runs)
        params.extend(r['params'] for r in runs)
        print(k,'bits/char',round(mean(r['test_bpc'] for r in runs),5))
    assert max(params)/min(params)<1.05
    for runs in groups(read('large'),[17],kinds).values():
        assert runs[0]['checkpoint_verified'] and runs[0]['steps']==8
        assert 'test_bpc' not in runs[0]


if __name__=='__main__':
    check()

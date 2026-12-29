"""Exploratory paired interaction. Computed after inspection of the main result."""
from verify import read, DOMAINS, HERE
from statistics import mean
import json
import numpy as np


def interaction(rows):
    # Positive means that delaying rehearsal helps more on the native graph.
    def gain(row, prefix):
        def final(m):
            return sum(row['scores'][prefix+m]['stages'][-1][2])
        classes = len(row['scores']['instant']['stages'][-1][2])
        return (final('sleep')-final('instant'))*100/(32*classes)

    rng = np.random.default_rng(618000)
    out = {}
    for mode,n in [('balanced',48),('skew',24)]:
        draws,means = [],[]
        for d in DOMAINS:
            values = [gain(row,'')-gain(row,'swap_') for row in rows
                      if row['domain']==d and row['mode']==mode]
            assert len(values)==n
            means.append(mean(values))
            samples = rng.integers(n,size=(10000,n))
            draws.append(np.asarray(values)[samples].mean(axis=1))
        out[mode] = dict(mean=mean(means),ci=np.percentile(np.mean(draws,axis=0),[2.5,97.5]).tolist(),
                         by_domain=dict(zip(DOMAINS,means)))
    return out


if __name__=='__main__':
    data = interaction(read('runs'))
    (HERE/'wiring.json').write_text(json.dumps(data,indent=2)+'\n')
    print(data)

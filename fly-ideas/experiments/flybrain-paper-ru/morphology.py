"""Descriptive runtime supplement for the Russian FlyBrain manuscript."""
from collections import Counter
import csv
from itertools import combinations
from pathlib import Path
import sys
import statistics as stats

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'fly-brain-v40'))
from study import connect


def describe(rows):
    assert len(rows)==3715 and sum(map(len,rows))==20280
    pairs=Counter(pair for r in rows for pair in combinations(sorted(r),2))
    cycles=sum(n*(n-1)//2 for n in pairs.values())
    return [len(pairs),sum(pairs.values()),cycles,max(pairs.values())]


def main():
    if len(sys.argv) != 2:
        raise SystemExit('Usage: python morphology.py NEW_OUTPUT.csv')
    original,_=connect('real',0)
    print('KC afferents:',sorted(Counter(map(len,original)).items()))
    data=[['original','',*describe(original)]]
    for seed in range(830001,830065):
        shuffled,_=connect('swap',seed)
        data.append(['swap',seed,*describe(shuffled)])
    assert len(set(r[3] for r in data))==1
    print(data[0])
    for j in (2,4,5):
        x=[r[j] for r in data[1:]]
        print(j,min(x),stats.mean(x),max(x),data[0][j]/stats.mean(x))
    with Path(sys.argv[1]).open('x',newline='') as f:
        csv.writer(f,lineterminator='\n').writerows([
          ['graph','seed','distinct_input_pairs','pair_instances','cycles4','max_common_targets'],*data])


if __name__=='__main__':
    main()

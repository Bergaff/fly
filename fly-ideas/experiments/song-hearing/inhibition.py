"""Exploratory paired disconnections in the simulated graph only."""
import json
from pathlib import Path
from collections import Counter
import sys
from transfer import run, HERE


def audit(folder):
    base=json.loads((HERE/'stable.json').read_text())['full']
    config=base['config']
    subset={(x['ipi'],x['repeat']) for x in base['rows'] if x['complete']}
    original=run(folder,config,subset,track=True)['rows']
    assert [{k:v for k,v in x.items() if k!='gross'} for x in original]==[
        x for x in base['rows'] if x['complete']]
    source=Counter()
    for x in original:
        source.update(x['gross'])
    lead=next(k for k,_ in source.most_common() if k)
    result={'ranking':dict(source.most_common(12)),'lead':lead,'comparisons':{}}
    for removal in (lead,'all'):
        altered=run(folder,config,subset,remove=removal)['rows']
        pairs=[]
        for a,b in zip(original,altered,strict=True):
            assert (a['ipi'],a['repeat'])==(b['ipi'],b['repeat'])
            pairs.append([a['ipi'],a['repeat'],sum(a['vPN1']),sum(b['vPN1']) if b['complete'] else None])
        result['comparisons'][removal]=pairs
    return result


if __name__=='__main__':
    print(json.dumps(audit(Path(sys.argv[1])),indent=2))

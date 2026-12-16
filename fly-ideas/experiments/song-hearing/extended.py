"""Exploratory: raise the edge budget for #1138, keeping original inputs and scale."""
import json
from pathlib import Path
import sys
import numpy as np
from direct import HERE, IPI, TEST, REPEATS
from transfer import run
from paired import paired

LIMIT=120_000_000
FINAL=600_000_000


def retry(folder,config,keys,removal=None):
    rows=run(folder,config,keys,remove=removal,limit=LIMIT)['rows']
    pending={(x['ipi'],x['repeat']) for x in rows if not x['complete']}
    if pending:
        again=run(folder,config,pending,remove=removal,limit=FINAL)['rows']
        repl={(x['ipi'],x['repeat']):x for x in again}
        rows=[repl.get((x['ipi'],x['repeat']),x) for x in rows]
    return rows,sorted(pending)


def assess(rows,scale):
    y=np.loadtxt(HERE/'peaks.csv',delimiter=',',skiprows=1)
    result={'trials':len(rows),'complete':sum(x['complete'] for x in rows)}
    if result['complete']==len(IPI)*REPEATS:
        peak=np.array([np.mean([x['peak'] for x in rows if x['ipi']==i]) for i in IPI])
        p=np.clip(peak*scale,0,1)
        error=np.abs(p[TEST]-y[5:,TEST]).mean(axis=1)
        result.update(prediction=p.tolist(),mae=float(error.mean()),by_fly=error.tolist())
    return result


def repeat(folder):
    base=json.loads((HERE/'stable.json').read_text())['full']
    config=base['config']
    missing={(x['ipi'],x['repeat']) for x in base['rows'] if not x['complete']}
    new,pending=retry(folder,config,missing)
    rows=[x for x in base['rows'] if x['complete']]+new
    valid={(x['ipi'],x['repeat']):x for x in rows if x['complete']}
    assert len(rows)==len(IPI)*REPEATS
    out=dict(limit=LIMIT,final_limit=FINAL,raised=pending,config=config,retried=new,baseline=assess(rows,config['scale']),
             paired=paired(folder,dict(config=config,rows=rows)),comparisons={})
    lead=json.loads((HERE/'inhibition.json').read_text())['lead']
    for removal in (lead,'all'):
        altered,again=retry(folder,config,valid,removal)
        pairs=[]
        for x in altered:
            key=x['ipi'],x['repeat']
            pairs.append([*key,sum(valid[key]['vPN1']),sum(x['vPN1']) if x['complete'] else None])
        out['comparisons'][removal]=dict(pairs=pairs,raised=again,**assess(altered,config['scale']))
    return out


if __name__=='__main__':
    print(json.dumps(repeat(Path(sys.argv[1])),indent=2,allow_nan=False))

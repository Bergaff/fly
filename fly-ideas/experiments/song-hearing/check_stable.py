"""Exploratory screen after all 80 full-graph transfers exceeded budget."""
import csv
from pathlib import Path
import sys
import json
import numpy as np
from direct import HERE, evaluate
from transfer import run


def diagnose(folder,curvefile):
    with (HERE.parent/'male-song/primary/runs.csv').open() as f:
        keep=np.array([i for i,r in enumerate(csv.DictReader(f)) if r['state']=='complete'])
    peaks=np.loadtxt(HERE/'peaks.csv',delimiter=',',skiprows=1)
    fit=evaluate(np.load(curvefile)[keep],peaks)
    cfg=fit['selected']['peak_40'].copy()
    cfg['index']=int(keep[cfg['index']])
    return dict(local=fit['scores']['peak_40'],full=run(folder,cfg))


if __name__=='__main__':
    print(json.dumps(diagnose(*map(Path,sys.argv[1:])),indent=2))

"""Audit published auditory curves and the sensitivity of the previous calibration."""
import csv
import hashlib
import json
from pathlib import Path
import sys
import numpy as np
from PIL import Image
from direct import HERE, IPI, TEST, evaluate
from read_peaks import extract


def verify(path,h):
    if hashlib.sha256(path.read_bytes()).hexdigest()!=h:
        raise ValueError(f'Check version of {path}')


def baker(path):
    verify(path,'74fb55e990e24c539154d4a96859ead8eb51766f844b316a662bcb8268ff3314')
    with path.open(encoding='utf8') as f:
        rows=list(csv.DictReader(f))
    x=np.array([[float(r[f'DATA_RESPONSE_IPI_{k}_MS']) for k in (16,36,56,76,96)]
                for r in rows])
    b1=[r['CELL_NAME'].startswith('B1-') for r in rows]
    return dict(rows=len(rows),distinct_profiles=len(np.unique(x,axis=0)),
                B1_rows=sum(b1),B1_distinct=len(np.unique(x[b1],axis=0)),
                B1_ratio56_36=float(x[b1][0,2]/x[b1][0,1]))


def aggregate(path):
    verify(path,'a67c90d2562a1be3e7aabb68a6567ca6c8511f750d8c19ca6f27f0f549d2e5f6')
    # Zhou 6L. Read the centres of the green error bars at ticks (log axis).
    x=np.asarray(Image.open(path),int)[3860:4540]
    green=(x[:,:,1]>x[:,:,0]+60)&(x[:,:,1]>x[:,:,2]+25)
    centers=[275,386,474,608,708,791,859,917,963,1009]
    y=np.array([np.median(np.where(green[:,j-8:j+9])[0])+3860 for j in centers])
    return (4545.5-y)/711


def social():
    # Pixel readings from Deutsch Fig.6B, male panel. Zero at y=369,
    # four units at y=250. Scale factor cancels after division by IPI 36.
    targets={'original_3F':[.17,.57,.60,.24,.31],
             '6B_single':369-np.array([331,256,252,320,312],float),
             '6B_group':369-np.array([343,262,345,361,369],float)}
    data=[]
    for series in ['primary','extension']:
        with (HERE.parent/f'male-song/{series}/runs.csv').open() as f:
            data.extend([[int(r[f'pC2l_{k}']) for k in [16,36,56,76,96]]
                         for r in csv.DictReader(f) if r['state']=='complete'])
    counts=np.array(data,float)
    eligible=counts[counts[:,1]>=5]
    y=eligible/eligible[:,1,None]
    out={}
    for name,target in targets.items():
        z=np.array(target)/target[1]
        a=abs(y[:,[0,3]]-z[[0,3]]).mean(1)
        b=abs(y[:,[2,4]]-z[[2,4]]).mean(1)
        ref=np.array([1,6,1,1,1])/6
        out[name]=dict(normalized_target=z.tolist(),eligible=len(y),fit=int(sum(a<=.30)),
                       both=int(sum((a<=.30)&(b<=.35))),
                       error1810_56=float(abs(ref[2]-z[2])),
                       error1810_held=float(abs(ref[[2,4]]-z[[2,4]]).mean()))
    return out


def main(src):
    peaks=np.loadtxt(HERE/'peaks.csv',delimiter=',',skiprows=1)
    alternative=extract(src/'fs-hi.jpg',True)
    means=aggregate(src/'zhou6.jpg')
    curves=np.load(src/'local.npy')
    d=evaluate(curves,peaks)
    assert d==json.loads((HERE/'direct.json').read_text())
    # Robustness of fixed predictions to a different digitization metric.
    sensitivity={k:float(abs(alternative[5:,TEST]-np.array(v['prediction'])[TEST]).mean())
                 for k,v in d['scores'].items()}
    report=dict(intervals=IPI.tolist(),mean_peaks=peaks.mean(0).tolist(),
                fig6L=means.tolist(),max_mean_gap=float(abs(peaks.mean(0)-means).max()),
                mean_55_minus_15=float((peaks[:,5]-peaks[:,0]).mean()),
                alternative_mae=sensitivity,Deutsch=social(),
                Baker=baker(src/'baker/plots/cb_ms/cell_tuning_model_table.csv'))
    print(json.dumps(report,indent=2))
    (HERE/'audit.json').write_text(json.dumps(report,indent=2,allow_nan=False)+'\n')


if __name__=='__main__':
    main(Path(sys.argv[1]))

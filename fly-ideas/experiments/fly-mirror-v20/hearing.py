"""Exploratory check on previously seen data, not a held-out validation."""
from pathlib import Path
import numpy as np
from scipy.optimize import isotonic_regression
import csv
import sys

Z=Path(__file__).resolve().parent.parent/'song-hearing/peaks.csv'


def trace(intervals,recovery):
    # First pulse fully available, graded amplitude for 39 further pulses.
    # Peak of a leaky integrator with 500 ms decay, no threshold.
    gain=1-np.exp(-intervals/recovery) if recovery else 1.
    decay=np.exp(-intervals/500)
    state=np.ones_like(intervals,dtype=float)
    peak=state.copy()
    for _ in range(39):
        state=state*decay+gain
        peak=np.maximum(peak,state)
    return peak


def cv():
    a=np.loadtxt(Z,delimiter=',')
    t,y=a[0],a[1:]
    assert y.shape==(10,10)
    models=[t,trace(t,0)]+[trace(t,r) for r in (5,10,20,40,80,160,320)]
    rows=[]
    for i in range(len(y)):
        for j in range(len(t)):
            train=np.delete(np.delete(y,i,axis=0),j,axis=1)
            pred=[]
            for x in models:
                xx=np.delete(x,j)
                coef=np.polyfit(xx,train.mean(axis=0),1)
                if x is not t and coef[0]<0:
                    coef=np.array([0,train.mean()])
                est=np.clip(np.polyval(coef,x),0,1)
                pred.append((abs(train-np.delete(est,j)).mean(),est[j]))
            chosen=min(range(2,len(models)),key=lambda k:pred[k][0])
            monotone=np.interp(t[j],np.delete(t,j),isotonic_regression(np.median(train,axis=0)).x)
            rows.append([i+1,int(t[j]),y[i,j],np.median(train),pred[0][1],pred[1][1],
                         pred[chosen][1],5*2**(chosen-2),monotone])
    return rows


if __name__=='__main__':
    data=cv()
    with Path(sys.argv[1]).open('x',newline='') as f:
        writer=csv.writer(f,lineterminator='\n')
        writer.writerow(['fly','ipi_ms','observed','constant','line','no_recovery','recovery','tau_ms','monotone'])
        writer.writerows(data)
    a=np.array(data)
    print(abs(a[:,2:3]-a[:,[3,4,5,6,8]]).mean(axis=0),np.unique(a[:,7],return_counts=True))

"""Direction-preserving aPN1 -> vPN1 subgraph. No fitted input or added synapses."""
import sys
import json
from pathlib import Path
import numpy as np
from numba import njit
from scipy.optimize import linprog
from scipy.optimize import isotonic_regression

HERE=Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'male-song'))
from sweep import SEED, design, stimuli, signature
from read_peaks import IPI
TRAIN=np.arange(0,10,2)
TEST=np.arange(1,10,2)
REPEATS=8


def load(folder):
    signature(folder)
    g=dict(np.load(folder/'graph.npz'))
    a,v=g['aPN1'],g['vPN1']
    assert np.all(g['sign'][a]==1) and np.all(g['sign'][v]==-1)
    weights=np.zeros((len(a),len(v)))
    for k,i in enumerate(a):
        s=slice(g['ptr'][i],g['ptr'][i+1])
        for j,body in enumerate(v):
            weights[k,j]=g['weight'][s][g['targets'][s]==body].sum()
    return g,weights


def events(seed,repeat):
    rng=np.random.default_rng([91503,seed,repeat])
    return rng.random((40,17)),rng.integers(0,3,size=(40,17))


@njit(cache=True)
def direct(w,threshold,tau,refractory,recovery,draws,jitter,ipi,number,participation,scale):
    # All edges have identical lag. A common time shift does not change peaks.
    v=np.zeros(len(threshold))
    ready=np.zeros(len(threshold),np.int32)
    previous=np.full(w.shape[0],-1)
    current=np.zeros((3,len(threshold)))
    probability=participation*(1-np.exp(-(ipi/scale)**2))
    peak=ca=0.
    total=sent=0
    last=0
    for p in range(number):
        current[:,:]=0.
        for i in range(w.shape[0]):
            if draws[p,i] >= (participation if p==0 else probability):
                continue
            sent+=1
            j=jitter[p,i]
            t=p*ipi+j
            gain=1. if previous[i]<0 else 1-.8*np.exp(-(t-previous[i])/recovery)
            previous[i]=t
            for k in range(len(threshold)):
                current[j,k]+=gain*w[i,k]
        for j in range(3):
            t=p*ipi+j
            decay=np.exp(-(t-last)/tau)
            ca*=np.exp(-(t-last)/500.)
            last=t
            for k in range(len(threshold)):
                if ready[k]<=t:
                    v[k]=v[k]*decay+current[j,k]
                    if v[k]>=threshold[k]:
                        v[k]=0
                        ready[k]=t+refractory
                        total+=1
                        ca+=1
            peak=max(peak,ca)
    return peak,total,sent


def curves(g,w):
    out=np.zeros((2048,2,3,10))
    for i,point in enumerate(design()):
        args,_,_=stimuli(g,point,SEED+1+i)
        th,tau,_,_,_,ref,_,rec=args
        for rep in range(REPEATS):
            # Two independent banks of events, shared across models.
            for bank,cols in enumerate((TRAIN,TEST)):
                draws,jit=events(bank,rep)
                for col in cols:
                    ipi=IPI[col]
                    for protocol,n in enumerate((40, (287//ipi)+1)):
                        out[i,protocol,:,col]+=direct(w,th[g['vPN1']],tau,ref,rec,
                            draws,jit,ipi,n,.7+.3*point[8],10+22*point[9])
    return out/REPEATS


def fit_scale(curves,y):
    # Least squares through the origin on training rows and intervals only.
    x=curves[:,TRAIN]
    scale=np.maximum(0,(x@y.mean(0))/np.maximum(np.square(x).sum(1),1e-12))
    train=np.clip(scale[:,None]*x,0,1)
    cost=np.abs(train[:,None,:]-y).mean((1,2))
    i=int(cost.argmin())
    return i,float(scale[i])


def evaluate(curves,peaks):
    y=peaks[:5,TRAIN]
    med=np.median(y,axis=0)
    x=IPI[TRAIN]
    # Least absolute deviation line fit.
    X=np.column_stack([np.ones(y.size),np.tile(x,len(y))])
    eye=np.eye(y.size)
    fit=linprog(np.r_[0.,0.,np.ones(y.size)],
                np.block([[X,-eye],[-X,-eye]]),np.r_[y.ravel(),-y.ravel()],
                bounds=[(None,None)]*2+[(0,None)]*y.size,method='highs')
    if not fit.success:
        raise RuntimeError(fit.message)
    guesses={'constant':np.full(10,np.median(y)),
             'line':np.clip(fit.x[0]+IPI*fit.x[1],0,1),
             'monotone':np.interp(IPI,x,isotonic_regression(med).x)}
    selected={}
    for mode,suffix in enumerate(('40','288ms')):
        for k,source in enumerate(('peak','counts','input')):
            name=source+'_'+suffix
            block=curves[:,mode,k,:]
            i,scale=fit_scale(block,y)
            selected[name]=dict(index=i,scale=scale)
            guesses[name]=np.clip(block[i]*scale,0,1)
    scores={}
    for name,p in guesses.items():
        errors=abs(peaks[5:,TEST]-p[TEST]).mean(axis=1)
        scores[name]=dict(prediction=p.tolist(),mae=float(errors.mean()),by_fly=errors.tolist(),
                          train=float(abs(y-p[TRAIN]).mean()))
    best=min(('constant','line','monotone','input_40','input_288ms'),key=lambda k:scores[k]['mae'])
    for name in ['peak_40','counts_40','peak_288ms','counts_288ms']:
        wins=int(sum(np.array(scores[name]['by_fly'])<scores[best]['by_fly']))
        scores[name].update(wins=wins,advances=wins>=4 and scores[name]['mae']<scores[best]['mae'])
    return dict(best_simple=best,selected=selected,scores=scores)


if __name__=='__main__':
    g,w=load(Path(sys.argv[1]))
    x=curves(g,w)
    np.save(sys.argv[2],x)
    y=np.loadtxt(HERE/'peaks.csv',delimiter=',',skiprows=1)
    r=evaluate(x,y)
    print(json.dumps(r,indent=2,allow_nan=False))

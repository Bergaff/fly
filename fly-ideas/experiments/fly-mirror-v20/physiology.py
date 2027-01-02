"""Reconstruct plotted calcium contrasts and summarise per animal."""
import csv
import json
from pathlib import Path
import sys
import numpy as np
from scipy.io import loadmat
from scipy.stats import ttest_1samp
from fetch import inputs

# panel, source folder suffix, ROI, sample sizes and two Bonferroni-adjusted
# probabilities in figure caption order (P to S, S to P).
GROUPS = {
    'pIP10':('Fig06/Fig06c-h','pIP10',[3],9,9,.21,.020),
    'pMP2':('Fig06/Fig06c-h','pMP2',[5,6],12,7,.0012,.0027),
    'dPR1':('Fig01/Fig1g-k','dPR1NP',[],10,10,.000968,.000395),
    'TN1A-2':('Fig01/Fig1g-k','TN1SGNP',[],6,6,.048,.045)
}


def calculate(folder):
    inputs(folder)
    result,records={},[]
    rng=np.random.default_rng(720043)
    for name,(panel,label,roi,n,animals,p1,p2) in GROUPS.items():
        path=folder/panel/'Data'/('Summary_'+label)
        d=loadmat(path/'SongTypePrefIndex.mat',squeeze_me=True)
        if roi:
            b=loadmat(path/'ResponseIndex.mat',squeeze_me=True)
            assert np.array_equal(b['ResponseIdx_FlyID'],d['ID_comb'])
            keep=(b['ResponseIdx']<.05)&np.isin(d['ROIID_comb'],roi)
        else:
            keep=d['nEvents_comb'].min(axis=0)>=6
        ids=d['ID_comb'][keep]
        keys=np.unique(ids)
        assert len(ids)==n and len(keys)==animals
        x=np.stack([d['Idx_'+k][keep]/d['Pre_'+k][keep] for k in ('PtoS','StoP')],axis=1)
        assert np.isfinite(x).all()
        pv=np.minimum(1,2*ttest_1samp(x,0).pvalue)
        assert np.allclose(pv,[p1,p2],rtol=.025,atol=0)
        z=np.stack([x[ids==k].mean(axis=0) for k in keys])
        for k,(a,b) in zip(keys,z):
            records.append([name,int(k),int((ids==k).sum()),float(a),float(b)])
        # Every resample carries both directions, including bilateral averages.
        m=np.c_[z,z[:,1]-z[:,0]]
        boot=m[rng.integers(animals,size=(20000,animals))].mean(axis=1)
        result[name]=dict(rois=n,flies=animals,authorP=pv.tolist(),
                          mean=m.mean(axis=0).tolist(),ci=np.percentile(boot,[2.5,97.5],axis=0).T.tolist(),
                          upDown=int(sum((z[:,1]>0)&(z[:,0]<0))),
                          downUp=int(sum((z[:,1]<0)&(z[:,0]>0))))
    return result,records


if __name__=='__main__':
    dest=Path(sys.argv[2])
    result,records=calculate(Path(sys.argv[1]))
    with (dest/'flies.csv').open('x',newline='') as f:
        w=csv.writer(f,lineterminator='\n')
        w.writerow(['group','local_fly','regions','pulse_to_sine','sine_to_pulse'])
        w.writerows(records)
    with (dest/'physiology.json').open('x') as f:
        json.dump(result,f,indent=2)
    for k,v in result.items():
        print(k,v['flies'],np.round(v['mean'],4),v['upDown'],v['downUp'],np.round(v['ci'][2],3))

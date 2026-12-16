"""Audit all chunks, count selectivity by cell and report calibration failures."""
from collections import Counter
import csv
import gzip
import json
from pathlib import Path
import sys
import numpy as np
from sweep import CHUNK, N, ORDER, design, signature, LIMIT

# Manual reading of male LJ trace, Fig 3F, Deutsch et al. 2019, in ORDER.
LJ = np.array([.57,.17,.24,.60,.31])
FIELDS = ('active','observe','command','weak','strict','strict_inhib','strict_excit')


def select(c):
    song,short,long,_,_,irregular,motor,turn = c.T
    weak = (song>=2) & (motor>=2)
    ctrl = np.maximum.reduce([short,long,irregular])
    return weak, weak & (song>ctrl) & (2*song>=3*ctrl) & (motor>turn) & (2*motor>=3*turn)


def fit(c):
    if not c[0]:
        return None,None
    errors = abs(c[:5]/c[0]-LJ/LJ[0])
    return float(errors[1:3].mean()),float(errors[3:5].mean())


def summarize(folder, parts, dest):
    sig = signature(folder)
    g = dict(np.load(folder/'graph.npz'))
    nodes = g['nodes']
    focus = np.flatnonzero(nodes==16767).item()
    excluded = np.zeros(len(nodes),bool)
    excluded[np.concatenate([g[k] for k in ('aPN1','vPN1','pIP10','DNa02','dPR1')])] = True
    stats = np.zeros((2,len(nodes),len(FIELDS)),int)
    status = Counter()
    aborted = Counter()
    dataset = []
    points = design()
    rows = []
    for block in range(N//CHUNK):
        with np.load(parts/f'part-{block:03}.npz') as raw:
            data=dict(raw)
        if data['sig'].item()!=sig or data['block'].item()!=block:
            raise ValueError(f'Bad chunk {block}')
        for j in range(CHUNK):
            i = block*CHUNK+j
            visits = data['visits'][j]
            sign = 'excit' if points[i,4]<.25 else 'inhib'
            group = data['ptr'][j:j+2]
            ids = data['ids'][slice(*group)]
            c = data['counts'][slice(*group)]
            row = [i,sign,int(data['period'][j])]
            if visits.min()<0:
                where = ORDER[np.argmin(visits)]
                if len(ids) or visits.min()>=-LIMIT:
                    raise ValueError('Malformed abort')
                aborted[where]+=1
                rows.append(row+['limit_'+where]+['']*21)
                continue
            if (np.any(visits<=0) or np.any(visits>LIMIT) or not np.all(np.diff(ids)>0)
                or ids.min()<0 or ids.max()>=len(nodes) or c.shape!=(len(ids),8)
                or np.any(c<0)):
                raise ValueError('Bad spike data')
            status['complete']+=1
            status['complete_'+sign]+=1
            group_l = c[np.isin(ids,g['pC2l'])].sum(0)
            marker = c[np.isin(ids,g['dPR1'])].sum(0)
            focal = c[ids==focus].sum(0)
            train,test = fit(group_l)
            matched = group_l[0]>=5 and train<=.30
            held = matched and test<=.35
            motor = marker[6]>=3 and marker[6]>marker[7]
            passed = held and motor
            status['silent_lj36'] += int(group_l[0]==0)
            status['enough_lj36'] += int(group_l[0]>=5)
            status['fit'] += int(matched)
            status['holdout'] += int(held)
            status['motor'] += int(motor)
            if passed:
                status['qualified']+=1
                status['qualified_'+sign]+=1
            if group_l[0]>=5:
                dataset.append(dict(index=i,train=train,test=test,counts=group_l[:5].tolist(),
                                    marker=marker[6:].tolist()))
            valid=~excluded[ids]
            ids,c=ids[valid],c[valid]
            weak,strict=select(c)
            changes = np.column_stack((c.any(1),c[:,0]>0,c[:,6]>0,weak,strict,
                                        strict & (sign=='inhib'),strict & (sign=='excit')))
            stats[0,ids] += changes
            if passed:
                stats[1,ids] += changes
            rows.append(row+['complete',int(matched),int(held),int(motor),int(passed),
                             train,test,*group_l[:5],*marker[6:],*focal])
    n1,n2 = status['qualified_inhib'],status['qualified_excit']
    enough = n1+n2>=30 and min(n1,n2)>=10
    robust = ((stats[1,:,5]>=.8*n1) & (stats[1,:,6]>=.8*n2) & enough)
    def cell(i):
        return dict(body_id=int(nodes[i]),cell_type=str(g['types'][i]),
                    complete=dict(zip(FIELDS,stats[0,i].tolist())),
                    qualified=dict(zip(FIELDS,stats[1,i].tolist())))
    def report(s):
        return {k:int(np.sum(s[:,i]>0)) for i,k in enumerate(FIELDS)}
    best = sorted(dataset,key=lambda x:x['train'])[:5]
    summary = dict(signature=sig,settings=N,eligible=int((~excluded).sum()),
        status={k:status[k] for k in ('complete','complete_inhib','complete_excit',
            'silent_lj36','enough_lj36','fit','holdout','motor','qualified','qualified_inhib',
            'qualified_excit')},aborted_by_first_condition=dict(aborted),
        male_lj_approx_36_16_76_56_96=LJ.tolist(), best_training=best,
        ever_complete=report(stats[0]),ever_qualified=report(stats[1]),
        focus=cell(focus),support_sufficient=enough,
        robust=[cell(i) for i in np.flatnonzero(robust)],
        most_strict_complete=[cell(i) for i in np.argsort(-stats[0,:,4],kind='stable')[:5]
                              if stats[0,i,4]>0])
    dest.mkdir(exist_ok=True,parents=True)
    (dest/'summary.json').write_text(json.dumps(summary,indent=2,allow_nan=False)+'\n')
    with (dest/'runs.csv').open('w',newline='') as f:
        writer=csv.writer(f,lineterminator='\n')
        writer.writerow(['index','glutamate','period_ms','state','fit','holdout','motor','qualified',
                         'train_mae','test_mae',*['pC2l_'+k for k in ORDER[:5]],
                         'dPR1_pIP10','dPR1_DNa02',*['id16767_'+k for k in ORDER]])
        writer.writerows(rows)
    with gzip.GzipFile(dest/'cells.csv.gz',mode='wb',mtime=0) as f:
        import io
        with io.TextIOWrapper(f,encoding='utf8',newline='') as stream:
            writer=csv.writer(stream,lineterminator='\n')
            writer.writerow(['body_id','type','eligible',*FIELDS,*['qualified_'+k for k in FIELDS]])
            for i,body in enumerate(nodes):
                writer.writerow([body,g['types'][i],int(not excluded[i]),*stats[:,i,:].ravel()])
    print(json.dumps(summary['status']),flush=True)


if __name__=='__main__':
    summarize(*map(Path,sys.argv[1:]))

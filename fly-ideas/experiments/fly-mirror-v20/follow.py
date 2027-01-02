"""Exploratory follow-up. Selected after observing the main paired screen."""
from model import setup, trainset, record, better, stimuli, qmc, np, sys, json, Path, CAP, fit


def follow(g,cap=CAP):
    ids=np.flatnonzero(g['types']=='GNG114')
    assert list(g['nodes'][ids])==[10365,513499]
    out={}
    for i in [21,42]:
        p=qmc.Sobol(10,scramble=True,seed=720041).random_base2(7)[i]
        args,base,period=stimuli(g,p,720042+i)
        args=(*args[:3],-1,*args[4:6],cap,args[7])
        batch=trainset(g,base,period)
        t=base[6][1]
        src=np.tile(g['pMP2'],len(t)//2)
        mixed=[]
        for lag in (period//4,period//2):
            times=np.r_[t,t+lag]
            order=np.argsort(times,kind='stable')
            mixed.append((np.r_[base[6][0],src][order],times[order]))
        motors=batch[7:]+[(src,t)]+mixed
        assert all(max(t)<348 for s,t in motors)
        c,vis,_=record(g,args,batch[:7]+motors)
        assert min(vis)>=0
        m=c[ids,7:]
        assert np.array_equal(m[:,2],c[ids,9])
        row=dict(period=period,motor=m.tolist(),dPR1=c[g['dPR1'],7:].sum(0).tolist(),
                 motorVisits=vis[7:],redraws=[])
        for j in range(64):
            seed=820000+100*i+j
            _,trains,_=stimuli(g,p,seed)
            b=trainset(g,trains[:6]+base[6:],period)
            x,vis,_=record(g,args,b[:7])
            r=dict(seed=seed,visits=vis)
            if min(vis)>=0:
                lj=x[g['pC2l']].sum(axis=0)
                a,h=fit(lj)
                r.update(counts=x[ids].tolist(),pC2l=lj.tolist(),hearing=bool(lj[0]>=5 and a<=.30 and h<=.35))
            row['redraws'].append(r)
        out[str(i)]=row
        print(i, m,flush=True)
    links={}
    for role in ['pMP2','pIP10','aPN1','vPN1','dPR1','pC2l','DNa02']:
        links[role]=[]
        for pre in g[role]:
            s=slice(g['ptr'][pre],g['ptr'][pre+1])
            links[role].append([int(g['nodes'][pre])]+[int(g['weight'][s][g['targets'][s]==j].sum()) for j in ids])
    out['inputs']=links
    return out


if __name__=='__main__':
    data=follow(setup(Path(sys.argv[1])),64*CAP if "--resolve" in sys.argv else CAP)
    with Path(sys.argv[2]).open('x') as out:
        json.dump(data,out,separators=(',',':'))

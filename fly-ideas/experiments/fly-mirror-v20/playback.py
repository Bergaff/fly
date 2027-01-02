"""One recorded sender. The stimulus label never enters the spike encoder."""
from scipy.io import loadmat, wavfile
from scipy.signal import butter,sosfiltfilt
from fetch import inputs
from model import (record,setup,better,stimuli,trainset,design,qmc,SEED,CAP,
                   IDS,np,json,sys,Path)

FOCUS=IDS+[10365,513499]


def samples(folder,sender=7):
    inputs(folder,audio=True)
    data=folder/'Fig06/Fig06c-h/Data/Summary_pMP2'
    labels=loadmat(data/'EthogramComb.mat')['Ethogram_comb'][sender-1]
    if sender==7:
        audio=data/'SongExplorer/groundtruth-data-07/MicStereo/MicStereoComb_20210525_01.wav'
    else:
        inputs(folder,extra=True)
        files=json.loads(Path(__file__).with_name('senders.json').read_text())
        audio,=[folder/i['path'] for i in files if f'groundtruth-data-{sender:02d}/' in i['path']]
    rate,wav=wavfile.read(audio,mmap=True)
    assert rate==10000 and wav.shape==(11400000,2)
    assert labels.shape==(1900000,6)
    filtered=sosfiltfilt(butter(3,[100,600],btype='bandpass',fs=rate,output='sos'),
                         wav[:,1].astype(float).reshape(6,-1),axis=1)
    for trial in range(6):
        for bout in range(6):
            offset=(15+bout*30)*rate
            z=labels[offset:offset+34*2880,trial].reshape(34,2880)
            clips=[]
            for code in (1,2):
                count=np.sum(z==code,axis=1)
                count[(z==3-code).any(axis=1)]=0
                best=int(count.argmax())
                if count[best]<288:
                    break
                start=offset+2880*best
                energy=(filtered[trial,start:start+2880].reshape(48,60)**2).sum(axis=1)
                clips.append((start,int(count[best]),energy))
            if len(clips)==2:
                yield trial,bout,clips


def encode(energy,seed,afferents):
    rng=np.random.default_rng(seed)
    assert energy.shape==(48,) and (energy>0).all()
    # Same random numbers for both sounds. Weighted sampling via exponential keys.
    u=-np.log(rng.random((len(afferents),48)))
    bins=np.argsort(u/energy,axis=1)[:,:6]
    times=(6*bins+3).ravel()
    order=np.argsort(times,kind='stable')
    return np.repeat(afferents,6)[order],times[order]


def playback(g,folder,cap=CAP,indices=(21,42,1810),sender=7):
    clips=list(samples(folder,sender))
    result={}
    for i in indices:
        p,seed=(design()[i],SEED+1+i) if i==1810 else (qmc.Sobol(10,scramble=True,seed=720041).random_base2(7)[i],720042+i)
        args,base,period=stimuli(g,p,seed)
        args=(*args[:3],args[3] if i==1810 else -1,*args[4:6],cap,args[7])
        batch=trainset(g,base,period)
        motor,vis,ok=record(g,args,batch)
        assert min(vis[7:])>=0
        m=ok & better(motor[:,9],motor[:,[7,8,10]].max(axis=1))
        alt=m & better(motor[:,11],motor[:,7:9].max(axis=1))
        total=np.zeros((len(ok),4),dtype='i4')
        n=0
        trials=[]
        for trial,bout,pair in clips:
            seed=910001+6*trial+bout
            perm=np.random.default_rng(seed+100).permutation(48)
            events=[encode(x if idx==0 else x[perm],seed,g['aPN1']) for idx in (0,1) for _,_,x in pair]
            c,vis,mask=record(g,args,events)
            mask[g["vPN1"]]=False  # active in hearing, excluded from screening
            assert np.array_equal(mask,ok)
            r=dict(trial=trial+1,bout=bout+1,windows=[list(t[:2]) for t in pair],visits=vis)
            if min(vis)>=0:
                n+=1
                total+=c
                r['focus']=c[np.searchsorted(g['nodes'],FOCUS)].tolist()
            trials.append(r)
        top=total[:,0]
        other=total[:,1:3].max(axis=1)
        h=ok & (top>=2*n) & (top>other) & (top*2>=3*other)
        joint=[dict(id=int(g['nodes'][j]),type=str(g['types'][j]),counts=total[j].tolist(),
                    motor=motor[j,7:].tolist(),alternate=bool(alt[j])) for j in np.flatnonzero(m&h)]
        result[str(i)]=dict(trials=trials,sign=args[3],complete=n,
                            totals=total[np.searchsorted(g['nodes'],FOCUS)].tolist(),
                            hearHits=int(sum(h)) if n else None,joint=joint if n else None)
        print(i,n,len(clips),int(sum(h)),len(joint),flush=True)
    return result


if __name__=='__main__':
    mode=sys.argv[4:]
    options={(): (CAP,(21,42,1810)), ("--extended",):(4*CAP,(21,42,1810)), ("--resolve",):(64*CAP,(42,))}
    data=playback(setup(Path(sys.argv[1])),Path(sys.argv[2]),*options[tuple(mode)])
    with Path(sys.argv[3]).open('x') as out:
        json.dump(data,out,separators=(',',':'))

"""One fixed readout per condition. No scoring output feeds back into the learner."""
from inputs6 import np, N, digest

CAP = 32
K = 64
METHODS = ('instant','sleep','short','mixed','locked','twice',
           'instant_uniform','sleep_uniform','instant_rise','sleep_rise',
           'swap_instant','swap_sleep')


class Learner:
    def __init__(self,nclasses,seed):
        self.w = np.zeros((N,nclasses),dtype='f4')
        self.seen = np.zeros(nclasses,dtype=bool)
        self.codes = np.empty((CAP,K),dtype='u2')
        self.labels = np.empty(CAP,dtype='u1')
        self.anchor = np.empty(CAP,dtype='f4')
        self.serial = np.empty(CAP,dtype='u2')
        self.draw = np.random.default_rng(seed+30)
        self.drop = np.random.default_rng(seed+31)
        self.used = self.updates = self.reads = 0

    @property
    def state(self):
        # Same reservation for all. Up to 40 deferred codes + target + serial per lesson.
        return sum(a.nbytes for a in (self.w,self.seen,self.codes,self.labels,self.anchor,self.serial))+40*(K*2+3)+2048

    def update(self,code,label):
        err = -self.w[code].sum(axis=0)*np.float32(.125)
        err[label] += 1
        self.w[code] += np.float32(.0625)*err
        self.updates += 1
        return np.float32(.25)*(err@err)

    def store(self,i,code,label,post):
        j = i if i<CAP else int(self.drop.integers(i+1))
        if j<CAP:
            self.codes[j],self.labels[j],self.anchor[j],self.serial[j] = code,label,post,i
            self.used = min(self.used+1,CAP)

    def replay(self,j,policy):
        count = min(8,max(1,j))  # j starts at zero
        assert self.used>=count
        slots = self.draw.permutation(self.used)[:count]
        self.reads += count
        errs = self.w[self.codes[slots]].sum(axis=1)*np.float32(.125)
        errs[np.arange(count),self.labels[slots]] -= 1
        loss = np.square(errs).sum(axis=1)
        if policy=='rise':
            loss -= self.anchor[slots]
        slot = slots[0 if policy=='uniform' else loss.argmax()]
        code,label = self.codes[slot],self.labels[slot]
        self.anchor[slot] = self.update(code,label)
        return int(self.serial[slot])

    def predict(self,codes):
        logits = self.w[codes].sum(axis=1)
        logits[:,~self.seen] = -np.inf
        return logits.argmax(axis=1)


def evaluate(method,ranks,labels,targets,seed,tape=None):
    """tape is privileged read-only instrumentation for the locked timing control."""
    assert method in METHODS
    name = method.removeprefix('swap_')
    timing,_,policy = name.partition('_')
    assert (tape is not None)==(timing=='locked')
    classes = len(targets)//32
    block = len(labels)//(classes//2)
    net = Learner(classes,seed)
    assert block in (32,40) and ranks.shape==(len(labels)+len(targets),K)
    stages,chosen = [],[]
    queries = ranks[len(labels):]

    def snapshot(end):
        # Only the evaluator can read test labels.
        pred = net.predict(queries[:end])
        return (pred==targets[:end]).reshape(-1,32).sum(axis=1).tolist()

    for start in range(0,len(labels),block):
        stop = start+block
        end = stop//block*64
        assert len(chosen)==start
        for i in range(start,stop):
            code,y = ranks[i],labels[i]
            net.seen[y] = True
            post = net.update(code,y)
            if timing=='twice' or timing=='instant' or (timing=='mixed' and i%2==0):
                if i==0 or timing=='twice':
                    # The first current record is the only candidate before storage.
                    net.reads += int(timing!='twice')
                    post = net.update(code,y)
                    chosen.append(i)
                else:
                    chosen.append(net.replay(len(chosen),policy))
            net.store(i,code,y,post)
            if timing=='short' and (i+1)%8==0 and i+1<stop:
                for _ in range(8):
                    chosen.append(net.replay(len(chosen),policy))
        debt = stop-len(chosen)
        assert debt==dict(instant=0,twice=0,mixed=block//2,short=8,sleep=block,locked=block)[timing]
        pre = snapshot(end)
        mid = pre
        if timing=='locked':
            # Materialise only the logged copies for this block, even if evicted later.
            requested = tape[start:stop]
            assert all(0<=idx<=i for i,idx in enumerate(requested,start))
            queue = ranks[requested],labels[requested]
        for j in range(debt):
            if timing=='locked':
                net.update(queue[0][j],queue[1][j])
                chosen.append(requested[j])
            else:
                chosen.append(net.replay(len(chosen),policy))
            if j+1==debt//2:
                mid = snapshot(end)
        post = snapshot(end) if debt else pre
        ids = chosen[start:stop]
        assert all(0<=i<stop for i in ids) and net.updates==2*stop
        stages.append([pre,mid,post,sum(i<start for i in ids),len(set(ids))])
    if timing not in ('twice','locked'):
        assert net.reads==sum(min(8,max(1,i)) for i in range(len(labels)))
    if timing=='locked':
        assert chosen==tape
    return dict(stages=stages,updates=net.updates,reads=net.reads,distinct=len(set(chosen)),
                trace=digest(chosen),state=net.state),chosen


def trial(data,domain,mode,seed,real,record=False):
    from time import perf_counter as clock
    from inputs6 import stream, ranking, connect
    t = clock()
    x,y,z,trace,base = stream(data,seed,mode)
    a,graph = ranking(x,real)
    times = dict(encode=clock()-t)
    t = clock()
    rows,_ = connect('swap',seed)
    b,size = ranking(x,rows)
    assert graph==size
    times['rewire']=clock()-t
    scores,example = {},{}
    tape = None
    for m in METHODS:
        t = clock()
        r,chosen = evaluate(m,b if m.startswith('swap_') else a,y,z,seed,tape if m=='locked' else None)
        times[m] = clock()-t
        if m=='instant':
            tape = chosen
        r['state'] += base+graph
        assert r['state']<=512*1024
        scores[m] = r
        if record:
            example[m] = chosen
    assert scores['instant']['trace']==scores['locked']['trace']
    if record:
        example.update(seed=seed,trace=trace,labels=y.tolist())
    return dict(domain=domain,mode=mode,seed=seed,flow=digest(trace),scores=scores),times,example

"""One online readout, four nested winner counts and a fixed-size replay memory."""
from inputs5 import N, np
from itertools import product

CAP = 32
KS = np.array([16,8,32,64])
SCALE = {int(k):np.float32(1/np.sqrt(k)) for k in KS}
FACTORS = ('width','hard','balance')
METHODS = {f'{a}{b}{c}':(None if a else 16,b,'diverse' if c else 'reservoir')
           for a,b,c in product(range(2),repeat=3)}
METHODS.update(k8=(8,0,'reservoir'),k32=(32,0,'reservoir'),k64=(64,0,'reservoir'),
               current=(16,0,'current'),fifo=(16,0,'fifo'),random_drop=(None,1,'class'),
               rewired=(None,1,'diverse'))


class Online:
    def __init__(self,method,classes,seed):
        self.fixed,self.hard,self.policy = METHODS[method]
        self.w = np.zeros((N+1,classes),dtype='f4')  # extra always-zero padding row
        self.seen = np.zeros(classes,dtype=bool)
        self.loss = np.zeros(4)
        self.idx = np.full((CAP,64),N,dtype='u2')
        self.size = np.zeros(CAP,dtype='u1')
        self.label = np.zeros(CAP,dtype='u1')
        self.bits = [0]*CAP
        self.replay = np.random.default_rng(seed+30)
        self.drop = np.random.default_rng(seed+31)
        self.n = self.used = self.updates = 0

    @property
    def state_bytes(self):
        # Account for a packed bitset per slot, plus generator, metadata and counters.
        return (sum(x.nbytes for x in (self.w,self.seen,self.loss,self.idx,self.size,self.label))
                +CAP*((N+7)//8)+2048)

    @property
    def k(self):
        return self.fixed or int(KS[self.loss.argmin()])

    def predict(self,ranks):
        k = self.k
        scores = self.w[ranks[:,:k]].sum(axis=1)*SCALE[k]
        scores[:,~self.seen] = -np.inf
        return scores.argmax(axis=1)

    def update(self,ids,y):
        scale = SCALE[len(ids)]
        err = -self.w[ids].sum(axis=0)*scale
        err[y] += 1
        self.w[ids] += np.float32(.5)*scale*err
        self.updates += 1

    def choose(self):
        # Draw the same ordered subset for priority and uniform policies.
        pick = self.replay.permutation(self.used)[:8]
        if not self.hard:
            return int(pick[0])
        vals = self.w[self.idx[pick]].sum(axis=1)/np.sqrt(self.size[pick].astype('f4'))[:,None]
        vals[np.arange(len(pick)),self.label[pick]] -= 1
        return int(pick[np.square(vals).sum(axis=1).argmax()])

    def victim(self,y,bits,k):
        if self.used<CAP:
            return self.used
        if self.policy=='reservoir':
            return min(CAP,int(self.drop.integers(self.n+1)))
        if self.policy=='fifo':
            return self.n%CAP
        labels = self.label.tolist()+[int(y)]
        counts = np.bincount(labels)
        largest = np.flatnonzero(counts==counts.max())
        c = largest[self.drop.integers(len(largest))]
        ids = [i for i,v in enumerate(labels) if v==c]
        if self.policy=='class':
            return ids[self.drop.integers(len(ids))]
        masks = self.bits+[bits]
        sizes = self.size.tolist()+[k]
        top,pairs = -1,[]
        for j,b in enumerate(ids):
            for a in ids[:j]:
                # Squared cosine preserves ordering for nonnegative binary vectors.
                sim = (masks[a]&masks[b]).bit_count()**2/(sizes[a]*sizes[b])
                if sim>top:
                    top,pairs = sim,[(a,b)]
                elif sim==top:
                    pairs.append((a,b))
        return pairs[self.drop.integers(len(pairs))][self.drop.integers(2)]

    def step(self,rank,y):
        k = self.k
        self.seen[y] = True
        if not self.fixed:
            # One pre-update readout. Losses affect the NEXT decision only.
            pre = np.cumsum(self.w[rank],axis=0)[KS-1]/np.sqrt(KS.astype('f4'))[:,None]
            pre[:,y] -= 1
            self.loss = .95*self.loss+.05*np.square(pre).sum(axis=1)
        ids = rank[:k]
        self.update(ids,y)
        replayed = None
        if self.used and self.policy!='current':
            replayed = self.choose()
            self.update(self.idx[replayed,:self.size[replayed]],self.label[replayed])
        else:
            self.update(ids,y)
        bits = sum(1<<int(i) for i in ids)
        slot = self.victim(y,bits,k) if self.policy!='current' else CAP
        if slot<CAP:
            self.idx[slot].fill(N)
            self.idx[slot,:k] = ids
            self.label[slot],self.size[slot],self.bits[slot] = y,k,bits
            self.used = min(self.used+1,CAP)
        self.n += 1
        return k,replayed,slot


def evaluate(method,ranks,labels,targets,seed,record=False):
    """Test labels and monitoring variables never enter Online.step."""
    classes = len(targets)//32
    block = len(labels)//(classes//2)
    net = Online(method,classes,seed)
    hits,changes,sizes,events = [],0,[0]*4,[]
    replay_ids,slots = set(),[-1]*CAP
    last = net.k
    rejected = 0
    for i,y in enumerate(labels):
        k,j,s = net.step(ranks[i],y)
        old = None if j is None else slots[j]
        if j is not None:
            assert 0<=old<i
            replay_ids.add(old)
        lost = slots[s] if s<CAP else i
        if s<CAP:
            slots[s] = i
        elif method!='current':
            rejected += 1
        sizes[{16:0,8:1,32:2,64:3}[k]] += 1
        changes += int(last!=k)
        last = k
        if record:
            events.append([int(y),k,old,None if lost==-1 else lost,net.k])
        if (i+1)%block==0:
            end = 64*((i+1)//block)
            pred = net.predict(ranks[len(labels):len(labels)+end])
            hits.append((pred==targets[:end]).reshape(-1,32).sum(axis=1).tolist())
    assert net.updates==2*len(labels) and not net.w[N].any()
    order = targets[::32]
    counts = np.bincount(net.label[:net.used],minlength=classes)[order].tolist()
    result = dict(hits=hits,widths=sizes,switches=changes,finalK=net.k,updates=net.updates,
                  kept=counts,rejected=rejected,distinct=len(replay_ids),state=net.state_bytes)
    return result,events

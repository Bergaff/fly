"""Numerical cross-checks independent of the large Feather files."""
import unittest
import numpy as np
from scipy.sparse import csr_matrix
from scipy.stats import qmc
from lif import simulate
from analyze import select,fit,LJ
from sweep import SEED,design,stimuli
from replicate import extension


def dense_reference(adj, sign, drive, times, blocked, duration, threshold, tau, inhibition,
                    glusign, lag, refractory, limit, recovery):
    n=len(sign)
    trains=np.zeros((duration,n))
    v=np.zeros(n)
    previous=np.full(n,-1)
    ready=np.zeros(n)
    gain=np.where(sign==2,glusign,sign).astype(float)
    gain[gain<0]*=inhibition
    for t in range(duration):
        v*=np.exp(-1/tau)
        if t>=lag:
            firing=trains[t-lag]>0
            scale=np.where(previous<0,1,1-.8*np.exp(-(t-lag-previous)/recovery))
            current=(scale*firing*gain)@adj
            previous[firing]=t-lag
            v+=np.where((ready<=t)&~blocked,current,0)
        crossed=v>=threshold
        trains[t,crossed]=1
        ready[crossed]=t+refractory
        v[crossed]=0
        trains[t,drive[times==t]]=1
    return trains.sum(axis=0)


class Tests(unittest.TestCase):
    def test_event_vs_every_millisecond(self):
        for seed in range(12):
            rng=np.random.default_rng(seed)
            adj=rng.integers(1,8,(18,18)).astype(float)*(rng.random((18,18))<.32)
            mat=csr_matrix(adj)
            blocked=np.arange(18)<3
            sign=rng.choice([1,-1,0,2],18)
            sign[:2]=1
            rest=(sign,np.tile(np.arange(2),10),np.repeat(np.arange(0,100,10),2),
                  blocked,113,rng.uniform(3.2,7.8,18),17.5,1.18,(-1)**seed,
                  1+seed%3,2+seed%4,1_000_000,41.)
            counts,used=simulate(mat.indptr,mat.indices,mat.data,*rest)
            self.assertGreater(used,0)
            np.testing.assert_array_equal(counts,dense_reference(adj,*rest))
            self.assertEqual(counts[2],0)

    def test_silence_and_limit(self):
        mat=csr_matrix([[0.,2.],[0.,0.]])
        options=(mat.indptr,mat.indices,mat.data,np.ones(2,np.int8))
        tail=(np.array([True,False]),10,np.ones(2),20.,1.,-1,2,2,0,50.)
        empty=np.empty(0,np.int64)
        c,used=simulate(*options,empty,empty,*tail)
        self.assertEqual(used,0)
        self.assertFalse(c.any())
        _,used=simulate(*options,np.array([0]),np.array([1]),*tail)
        self.assertLess(used,0)

    def test_conditions(self):
        g={'nodes':np.arange(21),'aPN1':np.arange(17),'pIP10':np.arange(17,19),
           'DNa02':np.arange(19,21)}
        for point in design()[:16]:
            _,trains,_=stimuli(g,point,28)
            np.testing.assert_array_equal(trains[0][0],trains[5][0])
            np.testing.assert_array_equal(trains[6][1],trains[7][1])
            for ids,t in trains:
                self.assertEqual(len(set(zip(ids,t))),len(ids))
                self.assertTrue(np.all(np.diff(t)>=0))

    def test_frozen_criteria(self):
        a,b=fit(np.rint(LJ*100))
        self.assertLess(a+b,1e-12)
        self.assertEqual(fit(np.zeros(5)),(None,None))
        w,s=select(np.array([[3,2,2,0,0,1,3,2],[3,2,3,0,0,2,3,1],[0]*8]))
        np.testing.assert_array_equal(w,[True,True,False])
        np.testing.assert_array_equal(s,[True,False,False])

    def test_extension(self):
        grid=qmc.Sobol(10,scramble=True,seed=SEED).random_base2(12)
        np.testing.assert_array_equal(np.vstack([design(),extension()]),grid)


if __name__=='__main__':
    unittest.main()

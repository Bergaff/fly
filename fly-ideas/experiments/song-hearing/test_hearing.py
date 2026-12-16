import json
import unittest
import numpy as np
from scipy.sparse import csr_matrix
from scipy.signal import lfilter
from direct import HERE, direct, events, IPI, evaluate, TRAIN, TEST
from recorded import recorded
from lif import simulate
from social_check import score


class HearingTests(unittest.TestCase):
    def test_direct_and_recorded_match_frozen_solver(self):
        for lag in (1,2,3):
            draws,jitter=events(1,lag)
            w=np.random.default_rng(lag).integers(1,10,(17,4)).astype(float)
            adj=np.zeros((21,21))
            adj[:17,17:]=w
            graph=csr_matrix(adj)
            for interval in (15,35,95):
                thresholds=np.arange(21,dtype=float)+10.25
                peak,total,sent=direct(w,thresholds[17:],18.,4,50.,draws,jitter,interval,40,.9,18.)
                p=np.full(40,.9*(1-np.exp(-(interval/18)**2)))
                p[0]=.9
                pulse,cell=np.nonzero(draws<p[:,None])
                t=pulse*interval+jitter[pulse,cell]
                order=t.argsort()
                args=(graph.indptr,graph.indices,graph.data,np.ones(21,dtype=np.int8),
                      cell[order],t[order],np.arange(21)<17,interval*40+60,thresholds,
                      18.,1.,-1,lag,4,10**6,50.)
                c,v,trace=recorded(*args,np.arange(21)>=17)
                base,visits=simulate(*args)
                np.testing.assert_array_equal(c,base)
                self.assertEqual(visits,v)
                self.assertEqual(total,c[17:].sum())
                self.assertEqual(sent,c[:17].sum())
                self.assertGreater(total,0)
                self.assertAlmostEqual(peak,lfilter([1],[1,-np.exp(-1/500)],trace).max())

    def test_no_parameter_selection_on_test(self):
        y=np.loadtxt(HERE/'peaks.csv',skiprows=1,delimiter=',')
        self.assertEqual(y.shape,(10,10))
        self.assertTrue(np.all(y[:,5]>y[:,0]))
        x=np.random.default_rng(42).random((40,2,3,10))
        a=evaluate(x,y)
        y[5:]=0
        y[:,TEST]=0
        b=evaluate(x,y)
        self.assertEqual(a['selected'],b['selected'])
        for k,r in a['scores'].items():
            self.assertEqual(r['prediction'],b['scores'][k]['prediction'])

    def test_protocol(self):
        self.assertFalse(set(TRAIN)&set(TEST))
        report=json.loads((HERE/'audit.json').read_text())
        self.assertLess(report['max_mean_gap'],.09)
        targets=report['Deutsch']
        r=score([dict(pC2l=[6,1,1,1,1]),dict(aborted='36')],targets)
        self.assertEqual(r['complete'],1)
        self.assertEqual(r['original_3F']['both'],0)
        self.assertEqual(r['6B_group']['both'],1)


    def test_paired_transfers(self):
        d=json.loads((HERE/'extended.json').read_text())
        base=json.loads((HERE/'stable.json').read_text())['full']
        self.assertEqual(d['config'],base['config'])
        runs=[r for r in base['rows'] if r['complete']]+d['retried']
        counts={(r['ipi'],r['repeat']):sum(r['vPN1']) for r in runs}
        self.assertEqual(len(counts),80)
        self.assertEqual(sum(counts.values()),97)
        self.assertEqual(sum(x['direct'] for x in d['paired'].values()),419)
        for key,total in [('SAD021_a',113),('all',2273)]:
            v=d['comparisons'][key]
            self.assertEqual(v['complete'],80)
            self.assertEqual(counts,{(i,j):before for i,j,before,_ in v['pairs']})
            self.assertEqual(total,sum(r[-1] for r in v['pairs']))
        self.assertTrue(all(b>a for _,_,a,b in d['comparisons']['all']['pairs']))

    def test_recurrence(self):
        d=json.loads((HERE/'recurrence.json').read_text())
        data=json.loads((HERE/'social.json').read_text())
        targets=json.loads((HERE/'audit.json').read_text())['Deutsch']
        self.assertEqual(score(data['rows'],targets),data['new'])
        self.assertEqual(d['complete'],data['new']['complete'])
        self.assertEqual(sum(x['strict'] for x in d['ranking']),
                         sum(r.get('strict',0) for r in data['rows']))
        self.assertTrue(all(x['extended']<=x['strict'] for x in d['ranking']))
        self.assertEqual([x['repeat'] for x in d['matched']],
                         [r['repeat'] for r in data['rows'] if 'aborted' not in r
                          and score([r],targets)['6B_group']['both']])
        for r in d['matched']:
            ref=next(x for x in data['rows'] if x['repeat']==r['repeat'])
            self.assertEqual(len(r['hits']),ref['strict'])


if __name__=='__main__':
    unittest.main()

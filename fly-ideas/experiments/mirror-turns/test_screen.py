import json
from pathlib import Path
import unittest
import numpy as np
from scipy.sparse import csr_matrix
from screen import preferences, propagate, tracks, visual_amplitude, screen, digest
from followup import stratified_null


class ScreenTests(unittest.TestCase):
    def test_positive_and_negative_controls(self):
        # A true invariant input to the detector, a reversed input,
        # and a nonselective response to straight walking.
        a = np.array([[[1.,0.],[0.,1.],[0.,0.]]])
        v = np.eye(2)
        b = preferences(a, v)
        np.testing.assert_array_equal(b, np.eye(2, dtype=bool))
        self.assertEqual((b & preferences(a,v)).sum(), 2)
        self.assertFalse((b & preferences(a,v[::-1])).any())
        self.assertFalse(preferences(np.ones_like(a),v).any())
        self.assertFalse(preferences(a, np.zeros_like(v)).any())

    def test_direction_and_sign(self):
        # 0 -> 1 excitatory, 1 -> 2 inhibitory
        w = csr_matrix([[0.,0,0],[1.,0,0],[0,-1.,0]])
        drive = np.eye(3)[:, :1]
        np.testing.assert_array_equal(propagate(w,drive,2).ravel(), [0.,1.,0.])
        np.testing.assert_array_equal(propagate(abs(w),drive,2).ravel(), [0.,1.,1.])

    def test_known_null(self):
        x = np.eye(2, dtype=bool)
        split = stratified_null(x,x,['l','r'],[1,1])
        self.assertEqual(split['mean'],2)
        pooled = stratified_null(x,x,['a','a'],[1,1])
        self.assertAlmostEqual(pooled['mean'],1,delta=.04)

    def test_trajectories(self):
        path = Path(__file__).with_name('turns.csv')
        report = json.loads(path.with_name('result.json').read_text())
        self.assertEqual(digest(path),report['trajectory_sha256'])
        trials, audit = tracks(path)
        self.assertEqual(audit,report['trials'])
        xy = trials[:,:,:,4:6]
        self.assertTrue((visual_amplitude(xy,1)[:,0,0] > visual_amplitude(xy,1)[:,1,0]).all())
        row,_ = screen(trials,np.eye(2),np.eye(2),.01)
        self.assertEqual((row['matched'],row['stable'],row['max_point_gap']), (2,0,0.))


    def test_published_counts(self):
        folder = Path(__file__).parent
        r = json.loads((folder/'result.json').read_text())
        for model in r['models'].values():
            self.assertEqual(len(set(x['root_id'] for x in model['weak_hits'])), model['matched'])
            self.assertEqual(model['overlap_either_side'], model['matched']+model['opposite'])
        follow = json.loads((folder/'followup.json').read_text())
        self.assertEqual(follow['same'],r['models']['base']['matched'])
        song = json.loads((folder/'song.json').read_text())
        self.assertEqual(len(set(c['body_id'] for c in song['cells'])),115)
        for group, cuts in song['counts_at_group_weight_cutoffs'].items():
            for n, counts in cuts.items():
                ear = [c for c in song['cells'] if c['group']==group
                       and max(c['from_aPN1'],c['from_vPN1'])>=int(n)]
                for key, direction in [('from','in'),('to','out')]:
                    self.assertEqual(sum(c[key+'_pIP10']>=int(n) for c in ear),
                                     counts['auditory_in_and_pIP10_'+direction])


if __name__ == '__main__':
    unittest.main()

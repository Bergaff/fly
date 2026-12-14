import unittest
import numpy as np
from wing_memory import lesion, movement, movie


class WingTest(unittest.TestCase):
    def test_direct_ablation(self):
        rng = np.random.default_rng(42)
        h = rng.random((20, 12))
        v = rng.normal(size=(12, 8))
        y = rng.normal(size=(20, 8))
        groups = rng.random((10, 4, 12)).argsort(axis=2)[:, :, :3]
        for triples, actual in zip(groups, lesion(h, v, y, groups)):
            direct = []
            for a, units in enumerate(triples):
                off = h.copy()
                off[:, units] = 0
                changes = ((off @ v-y)**2 - (h @ v-y)**2).reshape(4, -1).mean(1)
                direct.append(changes[a]-np.delete(changes, a).mean())
            self.assertAlmostEqual(actual, np.mean(direct))

    def test_time_reversal(self):
        for a in (0, 2):
            opened, closed = [movement(i, np.random.default_rng(7)) for i in (a, a+1)]
            np.testing.assert_allclose(opened[[-1, 0]], closed[[0, -1]])
            np.testing.assert_array_equal(movie(opened, np.random.default_rng(9))[::-1],
                                          movie(opened[::-1], np.random.default_rng(9)))


if __name__ == '__main__':
    unittest.main()

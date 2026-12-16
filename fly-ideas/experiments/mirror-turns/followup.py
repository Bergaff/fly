"""Exploratory controls after viewing result.json. No significance inference."""
from pathlib import Path
import collections
import sys
import json
import numpy as np
from screen import graph, propagate, preferences, tracks, visual_amplitude, screen


def stratified_null(visual, motor, sides, degree, bins=None, repeats=9999):
    # Reassign observed motor preferences only inside each stratum.
    # Preserve the number preferring each direction, and the number unselective.
    rng = np.random.default_rng(814)
    groups = collections.defaultdict(list)
    for i, side in enumerate(sides):
        key = (side, int(np.log2(max(1,degree[i]))) if bins else None)
        groups[key].append(i)
    counts = np.zeros(repeats, int)
    for indices in groups.values():
        ov = visual[:, indices]
        mv = motor[:, indices]
        if not (mv.any() and ov.any()):
            continue
        vl,vr = ov.sum(axis=1)
        ml,mr = mv.sum(axis=1)
        n = len(indices)
        # Distribute left motor labels over visual left, right and neither.
        left = rng.multivariate_hypergeometric([vl,vr,n-vl-vr], ml, size=repeats)
        counts += left[:,0]
        if mr:
            right_available = vr-left[:,1]
            counts += rng.hypergeometric(right_available, n-ml-right_available, mr)
    return dict(mean=float(counts.mean()), central95=np.quantile(counts,[.025,.975]).tolist(),
                at_least_observed=int((counts >= (visual & motor).sum()).sum()), draws=repeats)


def examine(folder):
    trials, _ = tracks(Path("turns.csv"))
    ids, labels, mat, s, _, _ = graph(folder)
    keep = ~sum(s.values()).any(axis=1)
    sides = np.array([label[1] for label in labels])
    base = propagate(mat, np.column_stack((s['LC10a'], s['DNa02'])), 3)
    v, m = np.split(base[keep], 2, axis=1)
    eye = preferences(visual_amplitude(trials[:,:,:,4:6], 1), v)
    own = preferences(np.array([[[.8,0],[0,.8],[0,0]]]), m)
    mask = (eye.any(0) & own.any(0))
    degree = np.diff(mat.indptr)[keep]
    out = {'joint':int(mask.sum()), 'same':int((eye & own).sum()),
           'side_of_preferred_action':int(((eye & own) &
              (sides[keep] == np.array(['left','right'])[:,None])).sum())}
    for k, select, bins in [('eligible_side_degree', np.ones_like(mask), True),
                             ('overlap_side',mask,False), ('overlap_no_side',mask,False)]:
        side = sides[keep][select] if k != 'overlap_no_side' else ['all']*sum(select)
        out[k] = stratified_null(eye[:,select], own[:,select], side, degree[select], bins)
    # Alternative internal drive. Determine sign from DNa02 output, without
    # looking at the visual response. No turn labels are supplied to LC10a.
    pfl = np.array([[label == ('PFL3', side) for side in ('left','right')]
                    for label in labels], float)
    internal = propagate(mat, pfl, 3)
    readout = s['DNa02'].T @ internal
    order = readout.argmax(axis=0)
    if len(set(order)) != 2 or np.any(np.ptp(readout, axis=0) == 0):
        raise ValueError("Cannot map PFL3 groups to opposite directions")
    eligible = keep & ~pfl.any(axis=1)
    alt, hits = screen(trials,base[eligible,:2],internal[eligible][:,order],.01)
    _, original = screen(trials,base[eligible,:2],base[eligible,2:],.01)
    out['pfl3'] = dict(n=pfl.sum(0).tolist(), dNa02_rows_pfl3_columns=readout.tolist(),
                       screen=alt, shared_with_base_on_restricted_pool=int((hits & original).sum()))
    return out


if __name__ == '__main__':
    print(json.dumps(examine(Path(sys.argv[1])), indent=2))

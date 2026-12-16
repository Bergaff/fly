"""Descriptive proxy screen, not neuronal recordings. See PLAN.md."""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import numpy as np
from scipy.sparse import csr_matrix

FILES = {
    "2025_Completeness_783.csv": "52b0ac6094cd32c546f8d4c341e094376f48f4e791f8db9b166de5dff8199ea4",
    "2025_Connectivity_783.parquet": "efeb23fb99098e9c390f6869969b2a121a2ee92c833cfc45ecb2c1d8e1af0347",
    "Supplemental_file1_neuron_annotations.tsv": "b214970b55d2fbe0853bba536fdcb9e28730f4eb7ab06f600491df795da683cd",
}
TYPES = ("LC10a", "DNa02", "LC11", "DNa01")
PAIRS = ((.4, 1.2), (1.2, .4), (.8, .8))


def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def graph(folder):
    import pyarrow.parquet as pq
    for name, sha in FILES.items():
        if digest(folder/name) != sha:
            raise ValueError(f'Unexpected file version: {name}')
    cells, edges, annotations = [folder/k for k in FILES]
    ids = np.loadtxt(cells, delimiter=',', usecols=0, dtype=np.int64, skiprows=1)
    if len(set(ids)) != len(ids):
        raise ValueError("Repeated root ID")
    with annotations.open(encoding='utf8') as f:
        ann = {int(row['root_id']): (row['cell_type'], row['side'])
               for row in csv.DictReader(f, delimiter='\t') if row['root_id'].isdigit()}
    labels = [ann.get(i, ('', '')) for i in ids]
    sources = {}
    for typ in TYPES:
        sources[typ] = np.array([[label == (typ, side) for side in ('left','right')]
                                 for label in labels], float)
        if not sources[typ].sum(axis=0).all():
            raise ValueError('Missing source: '+typ)
    cols = ['Presynaptic_Index','Postsynaptic_Index','Presynaptic_ID','Postsynaptic_ID',
            'Excitatory x Connectivity']
    data = pq.read_table(edges, columns=cols)
    pre, post, src, dst, weights = [data[k].to_numpy() for k in cols]
    if min(pre.min(), post.min()) < 0 or not (np.array_equal(ids[pre], src)
                                             and np.array_equal(ids[post], dst)):
        raise ValueError("Invalid edge mapping")
    denom = np.bincount(post, weights=np.abs(weights), minlength=len(ids))
    mat = csr_matrix((weights/denom[post], (post, pre)), shape=(len(ids),len(ids)))
    return ids, labels, mat, sources, len(pre), sum(i in ann for i in ids)


def propagate(mat, initial, hops):
    h = initial / initial.sum(axis=0)
    total = np.zeros_like(h)
    for _ in range(hops):
        h = np.maximum(0, mat @ h)
        total += h
    return total


def tracks(path):
    raw = np.loadtxt(path, skiprows=1, delimiter=',')
    expected = np.arange(20,32)
    if not (raw.shape == (12*3*70, 9) and np.isfinite(raw).all()
            and np.array_equal(np.unique(raw[:,0]), expected)):
        raise ValueError("Incomplete trajectory set")
    accepted, audit = [], []
    for seed in expected:
        block = raw[raw[:,0] == seed]
        triple = np.stack([block[(block[:,1:3] == pair).all(1)] for pair in PAIRS])
        if triple.shape != (3,70,9) or not np.allclose(triple[:,:,3], .005*np.arange(1,71)):
            raise ValueError('Invalid sample times')
        yaw = triple[:,-1,7]
        up = triple[:,:,8].min()
        valid = yaw[0] > .3 and yaw[1] < -.3 and abs(yaw[2]) < .3 and up > .8
        audit.append(dict(seed=int(seed), yaw=yaw.tolist(), min_up=float(up), used=bool(valid)))
        if valid:
            accepted.append(triple)
    if not accepted:
        raise ValueError("No valid trials")
    return np.stack(accepted), audit


def visual_amplitude(xy, view):
    # Observer at origin. A point on the very same path has identical bearing.
    x, y = (view * xy).transpose(3, 0, 1, 2)
    angle = np.arctan2(y, 10+x)
    return np.maximum(np.stack((angle, -angle), axis=-1), 0).mean(axis=2)


def preferences(amplitudes, response, threshold=.01):
    # all triples must pass independently; reference max across eligible cells
    ok = np.ones((2, len(response)), bool)
    for sample in amplitudes:
        activity = sample @ response.T
        for a in range(2):
            target = activity[a]
            other = np.maximum(activity[1-a], activity[2])
            ok[a] &= ((target > other) & (target-other >= .2*(target+other))
                      & (target >= threshold*target.max()))
    return ok


def screen(trials, visual, motor, cutoff):
    xy = trials[:,:,:,4:6]
    drives = trials[:,:,0,2] - trials[:,:,0,1]
    command = np.maximum(np.stack((drives,-drives), axis=-1), 0)
    own = preferences(command, motor, cutoff)
    back = preferences(visual_amplitude(xy, 1), visual, cutoff)
    front = preferences(visual_amplitude(xy, -1), visual, cutoff)
    both = own & back
    robust = both & front
    point = visual_amplitude(xy.copy(), 1)
    difference = (visual_amplitude(xy, 1) - point).reshape(-1, 2) @ visual.T
    result = dict(visual=int(back.sum()), motor=int(own.sum()),
                  overlap_either_side=int((own.any(0) & back.any(0)).sum()),
                  matched=int(both.sum()), opposite=int((own & back[::-1]).sum()),
                  facing_matched=int((own & front).sum()), stable=int(robust.sum()),
                  max_point_gap=float(np.abs(difference).max()),
                  stable_and_beats_point=int((robust & (difference.reshape(
                      len(trials), 3, -1)[:,:2] > 0).all(0)).sum()))
    return result, both


def run(folder, path):
    trials, audit = tracks(path)
    ids, labels, mat, sources, edges, annotated = graph(folder)
    keep = ~sum(sources.values()).any(axis=1)
    result = dict(trajectory_sha256=digest(path), inputs=FILES,
                  cells=len(ids), edges=edges, annotated=annotated, eligible=int(keep.sum()),
                  sources={k: v.sum(0).astype(int).tolist() for k,v in sources.items()},
                  trials=audit, used=len(trials), models={})
    ids = ids[keep]
    labels = [l for l,k in zip(labels,keep) if k]
    union, common = set(), None
    for name, hops, eye, dn in [('base',3,'LC10a','DNa02'), ('direct',1,'LC10a','DNa02'),
            ('five',5,'LC10a','DNa02'), ('LC11',3,'LC11','DNa02'),
            ('DNa01',3,'LC10a','DNa01'), ('unsigned',3,'LC10a','DNa02')]:
        if name == 'unsigned':
            mat = abs(mat)
        activity = propagate(mat, np.column_stack((sources[eye], sources[dn])), hops)[keep]
        v,m = np.split(activity, 2, axis=1)
        row, hit = screen(trials,v,m,.01)
        row['without_amplitude_floor'] = screen(trials,v,m,0)[0]
        matched = {(str(ids[i]), ('left','right')[a]) for a,i in zip(*np.where(hit))}
        if name == 'base':
            base = matched
        row['also_base_same_side'] = len(base & matched)
        union |= matched
        common = matched if common is None else common & matched
        row['weak_hits'] = [dict(root_id=str(ids[i]), cell_type=labels[i][0],
                                   anatomical_side=labels[i][1], preferred=('left','right')[a],
                                   impulse_left_right_visual_motor=activity[i].tolist())
                            for a,i in zip(*np.where(hit))]
        result['models'][name] = row
        print(name, {k:v for k,v in row.items() if isinstance(v,int)}, flush=True)
    result['union_cell_action_pairs'] = len(union)
    result['common_cell_action_pairs'] = len(common)
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data", type=Path)
    parser.add_argument("--tracks", type=Path, default=Path("turns.csv"))
    parser.add_argument("--out", type=Path, default=Path("local-result.json"))
    args = parser.parse_args()
    args.out.write_text(json.dumps(run(args.data,args.tracks), indent=2, allow_nan=False)
                        + '\n', encoding='utf8')

"""Supervised two-wing model. Angles in radians. Run from experiments."""
import os
os.environ["OPENBLAS_NUM_THREADS"] = os.environ["MKL_NUM_THREADS"] = "1"
import importlib
import json
from pathlib import Path
import numpy as np

encoder = importlib.import_module("67_piecewise_rich_observer_replay")
ACTIONS = ("left_open", "left_close", "right_open", "right_close")
T = 16


def movement(action, rng):
    t = np.linspace(0, 1, T) ** rng.uniform(.7, 1.4)
    if action % 2:
        t = 1 - t
    y = np.full((T, 2), rng.uniform(.32, .48))
    y[:, action // 2] = rng.uniform(.12, .25) + rng.uniform(.72, .96) * t
    return y


def movie(y, rng):
    # Two schematic views of a demonstrator, body centred, wings as rods.
    row, col = np.mgrid[:32, :48]
    x = col - 23.5 - rng.uniform(-1, 1)
    z = row - 9 - rng.uniform(-1, 1)
    body = (x / 3)**2 + ((z - 6) / 9)**2 < 1
    frames = np.broadcast_to(body, (T, 2, 32, 48)).copy()
    for side, sign in enumerate((-1, 1)):
        a = y[:, side, None, None, None]
        u = sign * x - 2
        v = z / np.array([1., .8])[:, None, None]
        length = u * np.sin(a) + v * np.cos(a)
        width = u * np.cos(a) - v * np.sin(a)
        frames |= (length > 0) & (length < 18) & (abs(width) < 1.6)
    return np.repeat(np.where(frames, 24, 230).astype('uint8')[..., None], 3, -1)


def dataset(seed, n, controls=False):
    rng = np.random.default_rng(seed)
    labels = np.repeat(np.arange(4), n)
    targets, features = [], []
    for action in labels:
        y = movement(action, rng)
        targets.append(y.ravel())
        film = movie(y, rng)
        views = [film]
        if controls:
            views += [film[[0]*T], film[::-1], film[rng.permutation(T)]]
        features.append([encoder.encode(v)[0] for v in views])
    return labels, np.array(targets), np.array(features).transpose(1, 0, 2)


def fit(x, y, rng):
    w = rng.normal(size=(x.shape[1], 64)) * .15
    v = rng.normal(size=(64, y.shape[1])) * .05
    for _ in range(400):
        h = np.maximum(x @ w, 0)
        error = (h @ v - y) / len(x)
        w -= .25 * x.T @ ((error @ v.T) * (h > 0))
        v -= .25 * h.T @ error
    return w, v


def responses(states, labels):
    means = np.array([s.reshape(4, len(labels)//4, -1).mean(1) for s in states])
    return means, (means - means.mean(1, keepdims=True)).min(0) * 4/3


def lesion(h, v, target, triples):
    # Exact MSE change from removing three additive contributions.
    residual = h @ v - target
    effect = np.zeros(len(triples))
    for action in range(4):
        rows = np.array_split(np.arange(len(h)), 4)[action]
        idx = triples[:, action]
        linear = (h[rows] * (residual[rows] @ v.T)).mean(0)
        gram = (h[rows].T @ h[rows] / len(rows)) * (v @ v.T)
        def delta(i):
            return (gram[i[:, :, None], i[:, None, :]].sum((1, 2))
                    - 2 * linear[i].sum(1)) / target.shape[1]
        effect += delta(idx) - sum(delta(triples[:, j]) for j in range(4) if j != action)/3
    return effect / 4


def run(seed):
    rng = np.random.default_rng(seed)
    train, dev, test = [dataset(seed*10+i, n, i == 2)
                        for i, n in enumerate((100, 30, 50))]
    _, y, films = train
    center = y.mean(0)
    mu = films[0].mean(0)
    scale = np.linalg.norm(films[0] - mu, axis=1).mean()

    def inputs(data):
        _, commands, views = data
        visual = [np.pad((f-mu)/scale, ((0, 0), (0, 2*T))) for f in views]
        motor = np.pad(commands-center, ((0, 0), (len(mu), 0)))
        return [visual[0], motor, *visual[1:]]

    w, v = fit(np.vstack(inputs(train)), np.tile(y-center, (2, 1)), rng)

    def states(data):
        return [np.maximum(x @ w, 0) for x in inputs(data)]

    _, scores = responses(states(dev), dev[0])
    selected = scores.argsort(axis=1)[:, -3:]
    labels, truth, _ = test
    hidden = states(test)
    means, margins = responses(hidden[:2], labels)
    random = rng.random((999, 4, 64)).argsort(axis=2)[:, :, :3]
    triples = np.concatenate([selected[None], random])
    units = {}
    for a, name in enumerate(ACTIONS):
        units[name] = [dict(id=int(i), means=means[:, :, i].tolist(),
                            confirmed=bool(margins[a, i] > 0 and
                                           np.all(means[:, :, i].argmax(1) == a)))
                       for i in selected[a]]
    passed = all(any(u['confirmed'] for u in group) for group in units.values())
    effects = {}
    for mode, h in zip(('observe', 'motor'), hidden):
        d = lesion(h, v, truth-center, triples)
        q = float(np.quantile(d[1:], .95))
        effects[mode] = dict(effect=float(d[0]), random95=q)
        passed &= d[0] > q

    def decode(memory):
        return memory @ v + center

    errors = {}
    for name, h in zip(('observe', 'motor', 'static', 'reverse', 'shuffle'), hidden):
        mse = ((decode(h)-truth)**2).reshape(4, 50, T, 2)
        errors[name] = dict(rmse=float(np.sqrt(mse.mean())),
                            by_action_axis=np.sqrt(mse.mean((1, 2))).tolist(),
                            by_trial=np.sqrt(mse.mean((2, 3))).tolist())
    passed &= all(errors['observe']['rmse'] < errors[k]['rmse']
                  for k in ('static', 'reverse', 'shuffle'))
    memory = np.empty(64)
    replay = []
    for i in (0, 150, 0):
        memory[:] = hidden[0][i]
        replay.append(decode(memory).reshape(T, 2).tolist())
    if replay[0] != replay[2] or replay[0] == replay[1]:
        raise RuntimeError("Overwrite failed")
    return dict(seed=seed, passed=bool(passed), units=units, effects=effects,
                errors=errors, replay=replay, targets=truth[[0, 150]].reshape(2,T,2).tolist())


if __name__ == '__main__':
    results = []
    for seed in range(710, 715):
        r = run(seed)
        results.append(r)
        print(seed, r['passed'], [sum(u['confirmed'] for u in g) for g in r['units'].values()],
              [round(e['rmse'], 4) for e in r['errors'].values()], r['effects'], flush=True)
    Path('wing-memory.json').write_text(json.dumps(results, allow_nan=False), encoding='utf8')

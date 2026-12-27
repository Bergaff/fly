"""One random end query per history. No labels for message validity or routing."""
import hashlib
import json
import subprocess
import sys
import time
import numpy as np
import torch
from torch import nn

torch.set_num_threads(1)
torch.use_deterministic_algorithms(True)
task = json.loads(subprocess.check_output(['node', 'shifts.js']))
types = [np.array(t) for t in task['types']]
eye3, eye4 = np.eye(3, dtype='f'), np.eye(4, dtype='f')


def batch(rng, n, overlap, sha, size=32):
    b = np.arange(size)
    slots = np.tile(np.repeat(np.arange(3), n), (size, 1))
    write = np.arange(n) < rng.integers(1, 3, (size, 3, 1))
    write = write.reshape(slots.shape)
    order = rng.random(slots.shape).argsort(axis=1)
    slots = slots[b[:, None], order]
    write = write[b[:, None], order]
    other, command = [pool[rng.integers(len(pool), size=slots.shape)] for pool in types]
    tags = np.where(write[..., None], command, other)
    names = rng.integers(8, size=slots.shape)
    q = rng.integers(3, size=size)
    selected = slots == q[:, None]
    last = 3*n - 1 - (write & selected)[:, ::-1].argmax(axis=1)
    y = names[b, last]
    rows = np.dstack((tags, slots, names)).astype('u1')
    sha.update(rows.tobytes() + q.astype('u1').tobytes())
    x = np.concatenate([eye3[tags[..., 0]], eye4[tags[..., 1]], eye3[slots], overlap[names]], axis=2)
    query = np.zeros((size, 1, 19), dtype='f')
    query[:, 0, 7:10] = eye3[q]
    query[:, 0, 18] = 1
    common = np.concatenate([np.pad(x, ((0, 0), (0, 0), (0, 1))), query], axis=1)
    split = np.concatenate([x[:, :, :7], x[:, :, 10:]], axis=2)[selected].reshape(size, n, 15)
    return dict(gate=(torch.from_numpy(x), torch.from_numpy(q)), common=(torch.from_numpy(common),),
                split=(torch.from_numpy(split),)), torch.from_numpy(y), rows, q


class Gate(nn.Module):
    def __init__(self):
        super().__init__()
        self.gate = nn.Sequential(nn.Linear(10, 216), nn.Tanh(), nn.Linear(216, 3), nn.Sigmoid())

    def forward(self, x, q):
        # Only the row asked for contributes to this history's loss.
        alpha = self.gate(x[:, :, :10])[torch.arange(len(q)), :, q]
        m = x.new_zeros(len(x), 8)
        for t in range(x.shape[1]):
            g = alpha[:, t, None]
            m = (1 - g) * m + g * x[:, t, 10:]
        return 10 * m


class Direct(nn.Module):
    def __init__(self, inputs, hidden):
        super().__init__()
        self.rnn = nn.GRU(inputs, hidden, batch_first=True)
        self.out = nn.Linear(hidden, 8)

    def forward(self, x):
        return self.out(self.rnn(x)[1][0])


def fit(seed, overlap):
    torch.manual_seed(seed)
    rng = np.random.default_rng(seed + 50000)
    sha = hashlib.sha256()
    nets = {'gate': Gate(), 'common': Direct(19, 22), 'split': Direct(15, 23)}
    optim = {k: torch.optim.Adam(m.parameters(), lr=.005) for k, m in nets.items()}
    curves = {k: [] for k in nets}
    score = dict.fromkeys(nets, 0)
    for step in range(1024):
        args, y, _, _ = batch(rng, [2, 4, 6][step % 3], overlap, sha)
        for k, net in nets.items():
            optim[k].zero_grad()
            logits = net(*args[k])
            nn.functional.cross_entropy(logits, y).backward()
            optim[k].step()
            score[k] += int((logits.argmax(1) == y).sum())
            if step % 64 == 63:
                curves[k].append(score[k])
                score[k] = 0
    args, y, rows, q = batch(np.random.default_rng(seed+70000), 6, overlap, hashlib.sha256(), 16)
    with torch.no_grad():
        checks = {k: m(*args[k]).tolist() for k, m in nets.items()}
    return dict(seed=seed, dataHash=sha.hexdigest(), curves=curves,
                counts={k: sum(p.numel() for p in m.parameters()) for k, m in nets.items()},
                weights={k: {name: p.flatten().tolist() for name, p in m.state_dict().items()}
                         for k, m in nets.items()},
                check=dict(rows=rows.tolist(), q=q.tolist(), y=y.tolist(), logits=checks))


if __name__ == '__main__':
    runs = []
    for seed, overlaps in task['banks']:
        start = time.monotonic()
        runs.append(fit(seed, np.asarray(overlaps, dtype='f')))
        print(seed, runs[-1]['counts'], round(time.monotonic()-start, 1), file=sys.stderr, flush=True)
    print(json.dumps(dict(torch=str(torch.__version__), numpy=np.__version__, runs=runs),
                     separators=(',', ':'), allow_nan=False))

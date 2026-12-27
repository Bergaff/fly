"""Final identity supervision only. Run from this directory. JSON on stdout."""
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
task = json.loads(subprocess.check_output(['node', 'task.js']))
events = [np.array(t) for t in task['types']]
eye3, eye4 = np.eye(3, dtype='f'), np.eye(4, dtype='f')


def batch(rng, n, overlaps, sha):
    # Uniform subset, then one to three writes in that subset.
    rank = rng.random((32, n)).argsort(axis=1).argsort(axis=1)
    write = rank < rng.integers(1, 4, (32, 1))
    other, command = [pool[rng.integers(len(pool), size=write.shape)] for pool in events]
    tags = np.where(write[..., None], command, other)
    names = rng.integers(8, size=write.shape)
    end = n - 1 - write[:, ::-1].argmax(axis=1)
    y = names[np.arange(32), end]
    sha.update(np.dstack((tags, names)).astype('u1').tobytes())
    x = np.concatenate((eye3[tags[..., 0]], eye4[tags[..., 1]], overlaps[names]), axis=2)
    return torch.from_numpy(x), torch.from_numpy(y)


class Selector(nn.Module):
    def __init__(self):
        super().__init__()
        self.gate = nn.Sequential(nn.Linear(7, 142), nn.Tanh(), nn.Linear(142, 1), nn.Sigmoid())

    def forward(self, x):
        g = self.gate(x[:, :, :7])
        m = x.new_zeros(len(x), 8)
        for t in range(x.shape[1]):
            m = (1 - g[:, t]) * m + g[:, t] * x[:, t, 7:]
        return 10 * m


class Direct(nn.Module):
    def __init__(self):
        super().__init__()
        self.rnn = nn.GRU(15, 13, batch_first=True)
        self.out = nn.Linear(13, 8)

    def forward(self, x):
        return self.out(self.rnn(x)[1][0])


def fit(seed, overlaps):
    torch.manual_seed(seed)
    rng = np.random.default_rng(seed + 50000)
    sha = hashlib.sha256()
    nets = {'gate': Selector(), 'gru': Direct()}
    optim = {k: torch.optim.Adam(m.parameters(), lr=.01) for k, m in nets.items()}
    curves = {k: [] for k in nets}
    score = dict.fromkeys(nets, 0)
    for step in range(768):
        x, y = batch(rng, [4, 8, 12][step % 3], np.asarray(overlaps, dtype='f'), sha)
        for k, net in nets.items():
            optim[k].zero_grad()
            logits = net(x)
            loss = nn.functional.cross_entropy(logits, y)
            loss.backward()
            optim[k].step()
            score[k] += int((logits.argmax(1) == y).sum())
            if step % 64 == 63:
                curves[k].append(score[k])
                score[k] = 0
    check_x, _ = batch(np.random.default_rng(seed+70000), 12, np.asarray(overlaps, dtype='f'), hashlib.sha256())
    with torch.no_grad():
        checks = {k: m(check_x).tolist() for k, m in nets.items()}
    return dict(seed=seed, dataHash=sha.hexdigest(), curves=curves,
                counts={k: sum(p.numel() for p in m.parameters()) for k, m in nets.items()},
                weights={k: {name: p.flatten().tolist() for name, p in m.state_dict().items()}
                         for k, m in nets.items()},
                check=dict(x=check_x.tolist(), logits=checks))


if __name__ == '__main__':
    runs = []
    for seed, overlaps in task['banks']:
        start = time.monotonic()
        runs.append(fit(seed, overlaps))
        print(seed, runs[-1]['counts'], round(time.monotonic()-start, 1), file=sys.stderr)
    print(json.dumps(dict(torch=str(torch.__version__), numpy=np.__version__, runs=runs),
                     separators=(',', ':'), allow_nan=False))

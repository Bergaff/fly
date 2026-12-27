"""Use the 0.8 generator and modules. task.js supplies a direct one-hot codebook."""
import hashlib
import json
from pathlib import Path
import sys
import time
import numpy as np
import torch
from torch import nn
import importlib.util

v8 = Path(__file__).resolve().parents[1] / 'fly-brain-v8'
spec = importlib.util.spec_from_file_location('train8', v8 / 'train.py')
old = importlib.util.module_from_spec(spec)
spec.loader.exec_module(old)


def fit(seed, overlap, expected):
    torch.manual_seed(seed)
    rng = np.random.default_rng(seed + 50000)
    sha = hashlib.sha256()
    nets = {'gate': old.Gate(), 'split': old.Direct(16, 23)}
    optim = {k: torch.optim.Adam(m.parameters(), lr=.005) for k, m in nets.items()}
    elapsed = dict.fromkeys(nets, 0)
    start = time.perf_counter()
    for step in range(1024):
        args, y, _, _ = old.batch(rng, [2, 4, 6][step % 3], overlap, sha)
        for k, net in nets.items():
            tick = time.perf_counter()
            optim[k].zero_grad()
            logits = net(*args[k])
            nn.functional.cross_entropy(logits, y).backward()
            optim[k].step()
            elapsed[k] += time.perf_counter() - tick
    elapsed['includingBatches'] = time.perf_counter() - start
    assert sha.hexdigest() == expected['dataHash']
    args, y, rows, q = old.batch(np.random.default_rng(seed+70000), 6, overlap, hashlib.sha256(), 16)
    with torch.no_grad():
        checks = {k: m(*args[k]).tolist() for k, m in nets.items()}
    result = dict(seed=seed, dataHash=sha.hexdigest(),
                  weights={k: {name: p.flatten().tolist() for name, p in m.state_dict().items()}
                           for k, m in nets.items()},
                  check=dict(rows=rows.tolist(), q=q.tolist(), y=y.tolist(), logits=checks))
    return result, elapsed


if __name__ == '__main__':
    runs, times = [], []
    expected = json.loads((v8 / 'models.json').read_text())['runs']
    for (seed, matrix), ref in zip(old.task['banks'], expected, strict=True):
        assert ref['seed'] == seed
        run, seconds = fit(seed, np.asarray(matrix, dtype='f'), ref)
        runs.append(run)
        times.append(seconds)
        print(seed, round(seconds['includingBatches'], 2), file=sys.stderr)
    print(json.dumps(dict(torch=str(torch.__version__), numpy=np.__version__, runs=runs),
                     separators=(',', ':'), allow_nan=False))
    if len(sys.argv) > 1:
        Path(sys.argv[1]).write_text(json.dumps(times, indent=2) + '\n')

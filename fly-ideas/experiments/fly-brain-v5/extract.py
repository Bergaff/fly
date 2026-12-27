"""Extract the recurrent projection in the exact KC order used by fly-memory."""
import json
from pathlib import Path
import sys
import numpy as np
import pyarrow.feather as pf
from scipy.sparse import csr_matrix

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "male-song"))
from prepare import sha, FILES


def extract(folder):
    for name, digest in FILES.items():
        if sha(folder / name) != digest:
            raise ValueError(f"Unexpected data version: {name}")
    graph = root / "fly-memory" / "graph.json"
    parts = json.loads(graph.read_text())
    ids = np.array([i for part in parts for i in part["kc"]], dtype=np.int64)
    assert len(set(ids)) == len(ids) == 3715
    nt = pf.read_table(folder / "nt.feather", columns=["body", "consensus_nt"])
    transmitters = dict(zip(nt[0].to_pylist(), nt[1].to_pylist()))
    assert all(transmitters.get(i) == "acetylcholine" for i in ids)
    tab = pf.read_table(folder / "male-weights.feather", columns=["body_pre", "body_post", "weight"])
    pre, post, w = [col.to_numpy() for col in tab.columns]
    ix = np.isin(pre, ids) & np.isin(post, ids) & (pre != post)
    index = {int(v): i for i, v in enumerate(ids)}
    row, col = [[index[i] for i in x[ix]] for x in (pre, post)]
    counts = csr_matrix((w[ix].astype(np.int64), (row, col)), shape=(len(ids), len(ids)))
    binary = counts >= 5
    binary.sort_indices()
    targets = [binary.indices[a:b].tolist() for a, b in zip(binary.indptr, binary.indptr[1:])]
    return dict(graphHash=sha(graph), inputHashes=FILES, minContacts=5, edges=binary.nnz,
                split=len(parts[0]["kc"]), targets=targets)


if __name__ == "__main__":
    result = extract(Path(sys.argv[1]))
    Path(sys.argv[2]).write_text(json.dumps(result, separators=(",", ":"), default=int) + "\n")
    print("cells", len(result["targets"]), "edges", result["edges"])

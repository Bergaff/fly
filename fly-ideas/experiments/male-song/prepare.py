"""Build the signed outgoing graph. All IDs are MaleCNS v1.0 body IDs."""
import hashlib
import json
from pathlib import Path
import re
import sys
import numpy as np
import pyarrow.feather as pf
from scipy.sparse import csr_matrix

FILES = {
    'male.feather': '2177e246113e4cfbf1e7772ec37c6da1955ff22e8063d0b1f833101f99a9a3b2',
    'male-weights.feather': '9b3beab17bad5f618be3f2c02d3139a8d07b822565919c013f1e5506d93e604b',
    'nt.feather': '95c9289220663abeb3409f3ad9e5a7f8a53f8093f5139d15502cd08da8879621'
}
ROLES = ['aPN1','vPN1','pIP10','DNa02','pC2l','pC2m','vPR6','dPR1']


def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()


def prepare(source, out):
    for name, digest in FILES.items():
        if sha(source/name) != digest:
            raise ValueError(f'Wrong version: {name}')
    ann = pf.read_table(source/'male.feather', columns=['bodyId','type','synonyms'])
    nt = pf.read_table(source/'nt.feather', columns=['body','consensus_nt'])
    table = pf.read_table(source/'male-weights.feather',columns=['body_pre','body_post','weight'])
    pre, post, w = [a.to_numpy() for a in table.columns]
    nodes = np.union1d(np.unique(pre),np.unique(post))
    labels = {i:(t or '', s or '') for i,t,s in zip(*[a.to_pylist() for a in ann.columns])}
    transmitter = dict(zip(nt[0].to_pylist(),nt[1].to_pylist()))
    nt_names = [transmitter.get(i) or 'unknown' for i in nodes]
    # 2 marks glutamate so the sensitivity analysis can switch its sign.
    codes = {'acetylcholine':1,'gaba':-1,'histamine':-1,'glutamate':2}
    sign = np.array([codes.get(k,0) for k in nt_names],np.int8)
    roles = {}
    for k in ROLES:
        roles[k] = np.array([j for j,i in enumerate(nodes) if i in labels and
                             (labels[i][0]==k if k in ROLES[2:4]+ROLES[6:] else
                              re.search(r'\b'+k+r'\b',labels[i][1]))],np.int32)
    assert all(map(len,roles.values())) and len(set(np.concatenate(list(roles.values())))) == sum(map(len,roles.values()))
    types = np.array([labels.get(i, ('',''))[0] for i in nodes])
    mat = csr_matrix((w.astype(np.float32),(np.searchsorted(nodes,pre),
                     np.searchsorted(nodes,post))), shape=(len(nodes),len(nodes)))
    info = dict(nodes=len(nodes), annotated=sum(int(i in labels) for i in nodes),
                rows=len(w), edges=mat.nnz, zero_output_edges=int(np.diff(mat.indptr)[sign==0].sum()),
                nt={k:nt_names.count(k) for k in sorted(set(nt_names))},
                groups={k:len(v) for k,v in roles.items()}, input_sha256=FILES)
    path=out/'graph.npz'
    out.mkdir(exist_ok=True,parents=True)
    np.savez(path, nodes=nodes,types=types, ptr=mat.indptr,targets=mat.indices,
             weight=mat.data,sign=sign,**roles)
    info['graph_sha256']=sha(path)
    (out/'graph.json').write_text(json.dumps(info,indent=2)+'\n')
    print(info)


if __name__ == '__main__':
    prepare(Path(sys.argv[1]),Path(sys.argv[2]))

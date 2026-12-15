"""Reconstruct the small binary projection from the verified MaleCNS files."""
import json
from pathlib import Path
import sys
import numpy as np
from scipy.sparse import csr_matrix
import pyarrow.feather as pf
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'male-song'))
from prepare import sha, FILES


def extract(folder):
    for name,digest in FILES.items():
        if sha(folder/name)!=digest:
            raise ValueError(name)
    ann=pf.read_table(folder/'male.feather',columns=['bodyId','class','somaSide'])
    nt=pf.read_table(folder/'nt.feather',columns=['body','consensus_nt'])
    transmitter=dict(zip(*[nt[k].to_pylist() for k in ('body','consensus_nt')]))
    links=pf.read_table(folder/'male-weights.feather',columns=['body_pre','body_post','weight'])
    pre,post,w=[links[k].to_numpy() for k in ('body_pre','body_post','weight')]
    nodes=np.union1d(np.unique(pre),np.unique(post))
    graph=csr_matrix((w.astype(np.float32),(np.searchsorted(nodes,pre),
                     np.searchsorted(nodes,post))), shape=(len(nodes),len(nodes)))
    labels={i:(c,s) for i,c,s in zip(*[ann[k].to_pylist() for k in ('bodyId','class','somaSide')])}
    parts=[]
    for side in ['L','R']:
        src=np.array([i for i,n in enumerate(nodes) if labels.get(n)==('ALPN',side)
                      and transmitter.get(n)=='acetylcholine'])
        dst=np.array([i for i,n in enumerate(nodes) if labels.get(n)==('Kenyon_Cell',side)])
        m=(graph[src][:,dst].T>=3).toarray()
        keep=m.sum(1)>=2
        dst,m=dst[keep],m[keep]
        keep=m.any(0)
        src,m=src[keep],m[:,keep]
        parts.append(dict(side=side,alpn=nodes[src].tolist(),kc=nodes[dst].tolist(),
                          inputs=[np.flatnonzero(row).tolist() for row in m]))
    return parts


if __name__=='__main__':
    data=extract(Path(sys.argv[1]))
    for a in data:
        print(a['side'],len(a['alpn']),len(a['kc']),sum(map(len,a['inputs'])))
    Path(sys.argv[2]).write_text(json.dumps(data,separators=(',',':'))+'\n')

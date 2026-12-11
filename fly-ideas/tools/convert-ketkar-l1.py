#!/usr/bin/env python3
"""Convert a locally supplied Ketkar MAT file. Requires numpy and scipy; no network."""
import argparse, hashlib, json, pathlib
import numpy as np
from scipy.io import loadmat
p=argparse.ArgumentParser(); p.add_argument('source'); p.add_argument('output'); a=p.parse_args()
source=pathlib.Path(a.source); raw=source.read_bytes(); d=loadmat(source,simplify_cells=True)['data']
responses=np.asarray(d['responses']); ids=np.asarray(d['flyIDs']); flies=np.asarray(d['fly_resp']); avg=np.asarray(d['fly_mean']); stimulus=np.asarray(d['stimulus'])
if responses.shape!=(66,901) or flies.shape!=(9,901) or avg.shape!=(901,) or stimulus.shape!=(901,) or d['gen_str']!='L1': raise ValueError('Unexpected data structure')
unique=np.unique(ids)
if len(unique)!=9 or not np.allclose(flies,np.array([responses[ids==i].mean(axis=0) for i in unique]),atol=1e-10) or not np.allclose(avg,flies.mean(axis=0),atol=1e-10): raise ValueError('Fly aggregation mismatch')
if not np.array_equal(np.unique(stimulus),np.arange(9)): raise ValueError('Unexpected stimulus codes')
obj={'schema':'ketkar-l1-staircase-v1','sha256':hashlib.sha256(raw).hexdigest(),'source':'https://doi.org/10.5281/zenodo.6335347','paper':'https://doi.org/10.7554/eLife.74937','sampleRateHz':10,'flyIds':unique.tolist(),'nRoi':66,'stimulusCodes':stimulus.tolist(),'mean':avg.tolist(),'flyTraces':flies.tolist()}
pathlib.Path(a.output).write_text(json.dumps(obj,separators=(',',':'))+'\n')
print('flies',unique.tolist(),'SHA-256',obj['sha256'])

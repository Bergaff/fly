#!/usr/bin/env python3
"""Build a small, reproducible browser data file from the pinned DoOR CSVs."""
import csv
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'experiments/source-data/door'
OUTPUT = ROOT / 'src/data/door-responses.json'
EXPECTED = {'door_response_matrix.csv':'bc2aa5414ff54d3a1399f5fe171e154bcadc754bcf323a3c27711a54f70848e2', 'odor.csv':'a31d1841cf90ce23ec149760a5efa38eae02de7820bb2300c3a7dba221745940'}
for name, expected in EXPECTED.items():
    actual = hashlib.sha256((SOURCE / name).read_bytes()).hexdigest()
    if actual != expected:
        raise SystemExit(f'SHA mismatch: {name}; expected {expected}; got {actual}')

def read(name):
    with (SOURCE / name).open(encoding='utf-8', newline='') as f:
        return list(csv.reader(f, delimiter=';'))

matrix, odor = read('door_response_matrix.csv'), read('odor.csv')
units = matrix[0]  # The source has R row names: data rows contain one extra first column.
assert len(set(units)) == len(units) == 78
meta = {}
for r in odor[1:]:
    assert len(r) == len(odor[0]) + 1
    key = r[3]
    assert key not in meta
    meta[key] = {'name': r[2] if r[2] != 'NA' else key, 'class': r[1] if r[1] != 'NA' else None, 'cas': r[5] if r[5] != 'NA' else None}
entries=[]
for row in matrix[1:]:
    assert len(row) == len(units) + 1 and row[0] in meta
    values = [None if x == 'NA' or x == '' else float(x) for x in row[1:]]
    assert all(x is None or 0 <= x <= 1 for x in values)
    entries.append({'key':row[0], **meta[row[0]], 'values':values})
assert len(entries) == 691 and len({e['key'] for e in entries}) == len(entries)
obj = {'schema':'door-consensus-v1','sourceCommit':'db323a496577c4b4a72b5c2fcd1859e07521ffb5','sourceSha256':EXPECTED,'units':units,'entries':entries}
OUTPUT.write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
print(f'Wrote {len(entries)} rows × {len(units)} units to {OUTPUT.relative_to(ROOT)}; sha256 {hashlib.sha256(OUTPUT.read_bytes()).hexdigest()}')

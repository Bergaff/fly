"""Fetch pinned public data into a user-owned cache. Never read personal notes."""
from pathlib import Path
import hashlib
import io
import json
import re
import urllib.request
import zipfile
import numpy as np

HERE = Path(__file__).resolve().parent
UCI = 'https://archive.ics.uci.edu/static/public/'
PARA = 'https://huggingface.co/datasets/merionum/ru_paraphraser/resolve/43265056790b8f7c59e0139acb4be0a8dad2c8f4/'
MINI = 'https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/resolve/'
REV = '2c4055b12046f11709e9df2c122e59ffbdc2f900'
FILES = {
    'pen.zip': (UCI+'81/pen+based+recognition+of+handwritten+digits.zip', '1e02bea023613c2b11c9492f6f34caf975420455934f3527d270cee9a1f03b64'),
    'letter.zip': (UCI+'59/letter+recognition.zip', '3b5f07a334697b6cace4fbae22940393a18fee596e73f68d97ce5973d52dc60f'),
    'har.zip': (UCI+'240/human+activity+recognition+using+smartphones.zip', 'c00b803081a5c797cd5e4b83700a9810b38d53d9d84e01917e090e1fdbc81031'),
    'test.jsonl': (PARA+'test.jsonl', '3358a2efd2a3a6bcc7d60a47ccd5c397d976d73569cbdee9b2e32891c0cf2f6f'),
    'train.jsonl': (PARA+'train.jsonl', 'c5b486526eb6eefe3d723e31ea80114cf1f7a60529024af610c3628ee5271c18'),
    'tokenizer.json': (MINI+REV+'/tokenizer.json','b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441'),
    'model_quantized.onnx': (MINI+REV+'/onnx/model_quantized.onnx','66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc')
}
GRAPH = HERE.parent/'fly-memory'/'graph.json'
NEWS = HERE.parent/'fly-brain-v30'/'news.json'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def checked(path, expected):
    data = path.read_bytes().replace(b'\r\n', b'\n')
    if sha(data) != expected:
        raise ValueError(f'Unexpected file {path}')
    return json.loads(data)


def graph():
    return checked(GRAPH, 'cbf84d437872beb047a0bb9ecd7640881f79ded37cd9ecc8fa9128f5021307b3')


def fetch(root, name):
    root.mkdir(exist_ok=True, parents=True)
    file = root/name
    url, digest = FILES[name]
    if not file.exists():
        urls = [url] + ([url.replace(REV, 'main')] if url.startswith(MINI) else [])
        for address in urls:
            try:
                with urllib.request.urlopen(address, timeout=180) as response:
                    data = response.read()
                if sha(data) == digest:
                    file.write_bytes(data)
                    break
            except OSError:
                if address == urls[-1]:
                    raise
    if not file.exists() or sha(file.read_bytes()) != digest:
        raise ValueError(f'Checksum failed for {file}')
    return file


def dataset(root, name):
    z = zipfile.ZipFile(fetch(root, name+'.zip'))
    if name == 'letter':
        rows = z.read('letter-recognition.data').decode().strip().splitlines()
        x = np.array([row[2:].split(',') for row in rows], dtype='f4')
        y = np.array([ord(row[0])-65 for row in rows])
        splits = [(x[:16000], y[:16000]), (x[16000:], y[16000:])]
    elif name == 'pen':
        arrays = [np.loadtxt(io.BytesIO(z.read('pendigits.'+s)), delimiter=',', dtype='f4')
                  for s in ('tra','tes')]
        splits = [(a[:, :-1], a[:, -1].astype(int)) for a in arrays]
    else:
        z = zipfile.ZipFile(io.BytesIO(z.read('UCI HAR Dataset.zip')))
        def load(part, key):
            return np.loadtxt(io.BytesIO(z.read(f'UCI HAR Dataset/{part}/{key}_{part}.txt')), dtype='f4')
        assert set(load('train','subject')).isdisjoint(load('test','subject'))
        splits = [(load(p,'X'), load(p,'y').astype(int)-1) for p in ('train','test')]
    seen, groups = set(), []
    for x, y in splits:
        assert np.isfinite(x).all()
        keep = []
        for i, row in enumerate(x):
            k = tuple(row)
            if k not in seen:
                seen.add(k)
                keep.append(i)
        groups.append((x[keep], y[keep], np.array(keep)))
    return groups


def norm(s):
    return ' '.join(re.findall('[а-яa-z0-9]+',s.lower().replace('ё','е')))


def pairs(root):
    old = checked(NEWS, '9d1d19ec38330baa99a542198c3dc3b6639fec6f950c7d7230b220052005d36e')
    seen = {norm(t) for d in old.values() for g in d.values() for r in g for t in r[:-1]}
    sets = {}
    for part in ('test','train'):
        rows = sorted(map(json.loads,fetch(root,part+'.jsonl').read_bytes().splitlines()),
                      key=lambda r: sha(('fly40/'+r['id']).encode()))
        sets[part] = []
        for label in ('1','-1'):
            group = []
            for row in rows:
                if row['class'] != label:
                    continue
                keys = {norm(row['text_1']),norm(row['text_2'])}
                if len(keys) == 2 and '' not in keys and not seen.intersection(keys):
                    seen.update(keys)
                    group.append(row)
                if len(group) == 64:
                    break
            sets[part].append(group)
    n = min(len(g) for groups in sets.values() for g in groups)
    return {p:a[:n]+b[:n] for p,(a,b) in sets.items()}

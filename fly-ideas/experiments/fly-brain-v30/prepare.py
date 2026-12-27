"""Reproduce the two disjoint news pools with the Python standard library."""
import json
import re
import sys
import hashlib
import urllib.request
from pathlib import Path

REV = '43265056790b8f7c59e0139acb4be0a8dad2c8f4'
SUMS = {'test': '3358a2efd2a3a6bcc7d60a47ccd5c397d976d73569cbdee9b2e32891c0cf2f6f',
        'train': 'c5b486526eb6eefe3d723e31ea80114cf1f7a60529024af610c3628ee5271c18'}


def load(name):
    file = name+'.jsonl'
    if len(sys.argv)>1:
        data = (Path(sys.argv[1])/file).read_bytes()
    else:
        url = 'https://huggingface.co/datasets/merionum/ru_paraphraser/resolve/'+REV+'/'+file
        data = urllib.request.urlopen(url,timeout=60).read()
    assert hashlib.sha256(data).hexdigest()==SUMS[name]
    return sorted(map(json.loads,data.splitlines()),key=lambda x: hashlib.sha256(('fly30/'+x['id']).encode()).digest())


def norm(s):
    return ' '.join(re.findall('[а-яa-z0-9]+',s.lower().replace('ё','е')))


def take(pool,label,n,background=False):
    picked=[]
    for row in pool:
        if row['class']!=label or row['id'] in used:
            continue
        text=[row['text_1'].strip()]
        if not background:
            text.append(row['text_2'].strip())
        keys=list(map(norm,text))
        if min(map(len,keys))<18 or len(set(keys))!=len(keys) or seen.intersection(keys):
            continue
        if any(len(x.encode())>210 or not re.search('[а-я]{4}',x) for x in keys):
            continue
        seen.update(keys)
        used.add(row['id'])
        picked.append([*text,row['id']])
        if len(picked)==n:
            return picked
    raise ValueError((label,n,len(picked)))


used,seen=set(),set()
train=load('train')
out={}
for name,rows in [('test',load('test')),('dev',train)]:
    out[name]=dict(pos=take(rows,'1',256),neg=take(rows,'-1',64))
for split in out.values():
    split['bg']=take(train,'-1',640,True)
print(json.dumps(out,ensure_ascii=False,separators=(',',':')))

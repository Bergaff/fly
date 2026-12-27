"""Recreate the balanced subsets. Python standard library, no unpacking to disk."""
import base64
import collections
import hashlib
import io
import json
from pathlib import Path
import struct
import sys
import urllib.request
import zipfile

FILES = {
    'digits': ('80/optical+recognition+of+handwritten+digits', '0d7b054fea010270e9b3f06411c654c5e59547732ad626381980baffe0a23fb0'),
    'gas': ('224/gas+sensor+array+drift+dataset', '91e8f466f202e7a093d657673ce47311c3e90416f7df3057966058961c351fe4'),
}


def archive(name):
    path, digest = FILES[name]
    if len(sys.argv) > 1:
        data = (Path(sys.argv[1]) / (name+'.zip')).read_bytes()
    else:
        with urllib.request.urlopen('https://archive.ics.uci.edu/static/public/'+path+'.zip', timeout=60) as f:
            data = f.read()
    assert hashlib.sha256(data).hexdigest() == digest
    return zipfile.ZipFile(io.BytesIO(data))


def subset(z, batches, n, digits=False):
    pools = collections.defaultdict(list)
    for batch in batches:
        filename = 'optdigits.'+batch if digits else 'Dataset/batch%d.dat' % batch
        for line, row in enumerate(z.read(filename).decode('ascii').splitlines(), 1):
            if digits:
                *x, y = map(int, row.split(','))
                assert len(x) == 64 and min(x) >= 0 and max(x) <= 16
                payload = ''.join('0123456789abcdefg'[i] for i in x)
            else:
                label, *fields = row.split()
                y = int(label)-1
                assert [int(f.split(':')[0]) for f in fields] == list(range(1,129))
                x = [float(f.split(':')[1]) for f in fields]
                payload = base64.b64encode(struct.pack('<128f', *x)).decode()
            key = hashlib.sha256(('fly2-v1/%s/%d' % (filename,line)).encode()).digest()
            pools[y].append((key,[batch,line,y,payload]))
    assert sorted(pools) == list(range(10 if digits else 6))
    assert min(map(len,pools.values())) >= n
    return [[v for _,v in sorted(pools[y])[:n]] for y in sorted(pools)]


def main():
    d, g = archive('digits'), archive('gas')
    data = {'digits': {'pool': subset(d,['tra'],168,True),'writers': subset(d,['tes'],128,True)},
            'gas': {'pool': subset(g,range(1,6),72),'middle': subset(g,[6,7],128),'late': subset(g,[10],128)}}
    for task in data.values():
        codes = [v[-1] for split in task.values() for cl in split for v in cl]
        assert len(set(codes)) == len(codes)
    print(json.dumps(data,separators=(',',':')))


if __name__ == '__main__':
    main()

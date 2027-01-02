"""Read selected ZIP members by HTTP Range, without executing the MATLAB code."""
import json
import hashlib
from pathlib import Path
import struct
import sys
import time
from urllib.request import urlopen, Request
import zlib

FILES=json.loads(Path(__file__).with_name('inputs.json').read_text())


def member(item):
    size=item['length']
    start=item['offset']
    end=start+size+511
    url='https://api.figshare.com/v2/file/download/'+str(item['archive'])
    req=Request(url,headers={'Range':f'bytes={start}-{end}'})
    with urlopen(req,timeout=60) as f:
        if f.status!=206 or not f.headers['Content-Range'].startswith(f'bytes {start}-{end}/'):
            raise ValueError('Expected range response')
        raw=f.read(end-start+1)
    n,m=struct.unpack_from('<HH',raw,26)
    if raw[:4]!=b'PK\x03\x04' or raw[30:30+n].decode()!=item['path']:
        raise ValueError('Archive changed')
    return zlib.decompress(raw[30+n+m:30+n+m+size],-15)


def inputs(folder,download=False,audio=False,extra=False):
    files=json.loads(Path(__file__).with_name('audio_inputs.json').read_text()) if audio else FILES
    if extra:
        files=json.loads(Path(__file__).with_name('senders.json').read_text())
    for item in files:
        path=folder/item['path']
        if download and not path.exists():
            for i in range(3):
                try:
                    data=member(item)
                    break
                except OSError:
                    if i==2:
                        raise
                    time.sleep(2**i)
            if hashlib.sha256(data).hexdigest()!=item['sha256']:
                raise ValueError(path)
            path.parent.mkdir(parents=True,exist_ok=True)
            with path.open('xb') as f:
                f.write(data)
        if hashlib.sha256(path.read_bytes()).hexdigest()!=item['sha256']:
            raise ValueError(path)


if __name__=='__main__':
    inputs(Path(sys.argv[1]),True)
    inputs(Path(sys.argv[1]),True,True)
    print('Verified eleven members from Figshare 25041485 v1')
    if '--senders' in sys.argv:
        inputs(Path(sys.argv[1]),True,extra=True)
        print('Verified additional recordings and dataset manifest')

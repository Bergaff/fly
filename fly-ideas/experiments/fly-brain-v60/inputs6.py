"""Re-use FlyBrain 5.0 streams and add the UCI ISOLET speaker holdout."""
from pathlib import Path
import hashlib
import io
import json
import sys
import zipfile

HERE = Path(__file__).resolve().parent
OLD = HERE.parent/'fly-brain-v50'
sha = lambda b: hashlib.sha256(b).hexdigest()
if sha((OLD/'inputs5.py').read_bytes().replace(b'\r\n',b'\n'))!='5f6e7a0e3eb20846ce6e5972735fa7affa41348e13bce8f591eaa69466a0e43f':
    raise ValueError('Expected the published FlyBrain 5.0 inputs')
sys.path.insert(0,str(OLD))
import inputs5 as prior
from inputs5 import np, sources, stream, connect, ranking, N, D
sys.path.remove(str(OLD))
from unlzw3 import unlzw

DOMAINS = prior.DOMAINS + ('isolet',)
COUNTS = {'balanced':48, 'skew':24}
sources.FILES['isolet.zip'] = (sources.UCI+'54/isolet.zip','fe2e0d45f1057d112e051d309070992fc178e7f6922cc7b4e8b2bd310303a053')


def dataset(cache,name):
    if name!='isolet':
        return prior.dataset(cache,name)
    groups, seen = [], set()
    with zipfile.ZipFile(sources.fetch(cache,'isolet.zip')) as f:
        for part in ('isolet1+2+3+4','isolet5'):
            raw = unlzw(f.read(part+'.data.Z'))
            array = np.loadtxt(io.BytesIO(raw),delimiter=',',dtype='f4')
            x,y = array[:,:-1],array[:,-1].astype(int)-1
            assert np.isfinite(x).all() and x.shape[1]==617 and set(y)==set(range(26))
            keep = []
            for i,row in enumerate(x):
                key = tuple(row)
                if key not in seen:
                    seen.add(key)
                    keep.append(i)
            groups.append((x[keep],y[keep],np.array(keep)))
    return groups


def seeds(domain,mode):
    first = 6100001+100000*DOMAINS.index(domain)+1000000*(mode=='skew')
    return [first+997*i for i in range(COUNTS[mode])]


def digest(item):
    return sha(json.dumps(item,sort_keys=True,separators=(',',':'),allow_nan=False).encode())

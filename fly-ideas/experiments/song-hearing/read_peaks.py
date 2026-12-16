"""Numerical digitization of the ten male vPN1 traces summarized in panel B."""
import hashlib
from pathlib import Path
import sys
import numpy as np
from PIL import Image
from scipy.stats import wilcoxon

IPI = np.array([15,20,25,35,45,55,65,75,85,95])


def extract(path, chromatic=False):
    if hashlib.sha256(path.read_bytes()).hexdigest() != 'e9a5fd1a7a81e3c34b3ae144e81998390ac4772b4375a5c2937ab02e151a115e':
        raise ValueError('Expected original 3148 by 3092 journal JPEG.')
    img=np.asarray(Image.open(path),float)
    # Interior RGB medians, nearest colour on printed scale. Axis labels 1, .5, 0.
    ys=np.arange(2688,2956)
    bar=np.median(img[ys,1346:1380],axis=1)
    def sample(dx,dy):
        raw=np.array([[np.median(img[y+dy-6:y+dy+7,x+dx-10:x+dx+11],axis=(0,1))
                       for x in np.rint(np.linspace(256,1076,10)).astype(int)]
                      for y in np.rint(np.linspace(2470,2892,10)).astype(int)])
        if chromatic:
            def norm(c):
                centered=c-c.min(axis=-1,keepdims=True)
                return centered/np.maximum(centered.max(axis=-1,keepdims=True),1)
            distance=np.square(norm(raw)[:,:,None,:]-norm(bar)).sum(-1)
            distance+=.07*np.square((raw[:,:,None,:]-bar)/255).sum(-1)
            match=distance.argmin(-1)
            return np.clip((2940-ys[match])/234,0,1)
        match=np.square(raw[:,:,None,:]-bar).sum(-1).argmin(-1)
        return np.clip((2940-ys[match])/234,0,1)
    result=sample(0,0)
    print('max change under sampling offsets:',max(abs(result-sample(a,b)).max()
          for a in (-15,15) for b in (-7,7)))
    return result


if __name__=='__main__':
    y=extract(Path(sys.argv[1]))
    print(y.round(2),y.mean(0).round(2))
    print('within animal 55-15:',(y[:,5]-y[:,0]).round(3),wilcoxon(y[:,5]-y[:,0]))
    np.savetxt('peaks.csv',y,delimiter=',',fmt='%.4f',header=','.join(map(str,IPI)),comments='')

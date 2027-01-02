"""Assemble the offline Russian data explorer from the numeric results."""
import json
from verify import read,BASE,FOCUS


def build():
    short=read('playback.json')
    more=read('extended.json')
    all_pairs={**more,**read('resolved.json')}
    data=dict(ids=FOCUS,phys=read('physiology.json'),flies=read('flies.csv'),
              main=read('runs.json.gz')[0],listen=[short,more,all_pairs],
              hearing=read('hearing.csv'),
              extra={i:read(f'fly{i}.json') for i in [1,3,4,5,9]})
    bundle=json.dumps(data,ensure_ascii=False,separators=(',',':'),allow_nan=False)
    assert '</script' not in bundle.lower()
    return (BASE/'template.html').read_text(encoding='utf8').replace('/*DATA*/',bundle)


if __name__=='__main__':
    (BASE/'view.html').write_bytes(build().encode())

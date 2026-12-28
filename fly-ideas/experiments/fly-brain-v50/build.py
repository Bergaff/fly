"""Generate a self-contained offline demonstration and results browser."""
from pathlib import Path
import json


def render():
    def read(name):
        return Path(name).read_text(encoding='utf8')
    data = json.loads(read('analysis.json'))
    data['followup'] = json.loads(read('followup-analysis.json'))
    data['examples'] = {k:dict(seed=v['seed'],events=v['events']) for k,v in json.loads(read('examples.json')).items()}
    data['medians'] = json.loads(read('medians.json'))
    for mode in ('balanced','skew'):
        for eff in data[mode]['effects'].values():
            for k in list(eff):
                if k!='final':
                    del eff[k]
    graph = [{'inputs':r['inputs'],'alpn':[0]*len(r['alpn'])}
             for r in json.loads(read('../fly-memory/graph.json'))]
    out = read('template.html')
    for key,source in [('DEMO',read('demo.js')),('STUDY',json.dumps(data,separators=(',',':'))),
                       ('GRAPH',json.dumps(graph,separators=(',',':'))),('APP',read('app.js'))]:
        assert out.count('/*'+key+'*/')==1 and '</script' not in source.lower()
        out = out.replace('/*'+key+'*/',source)
    return out


if __name__=='__main__':
    Path('brain.html').write_bytes(render().encode())

"""Bundle aggregate results and twelve example logs. No network access."""
from verify import read, HERE


def render():
    import json
    data = read('analysis')
    data['medians'] = read('medians')
    data['examples'] = {}
    rows = {r['seed']:r for r in read('runs')}
    schedules = ['sleep','locked','sleep_uniform','sleep_rise']
    for name,e in read('examples').items():
        scores = rows[e['seed']]['scores']
        phases = {m:scores[m]['stages'] for m in schedules}
        data['examples'][name] = dict(seed=e['seed'],phases=phases,**{m:e[m] for m in schedules})
    for mode in ('balanced','skew'):
        for eff in data[mode]['effects'].values():
            for k in list(eff):
                if k!='final':
                    del eff[k]
    page = (HERE/'template.html').read_text(encoding='utf8')
    for key,source in [('DATA',json.dumps(data,separators=(',',':'))),('APP',(HERE/'app.js').read_text(encoding='utf8'))]:
        assert page.count('/*'+key+'*/')==1 and '</script' not in source.lower()
        page = page.replace('/*'+key+'*/',source)
    return page


if __name__=='__main__':
    (HERE/'brain.html').write_bytes(render().encode())

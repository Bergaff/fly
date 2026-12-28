from pathlib import Path
import json
from statistics import median

def read(name):
    return json.loads(Path(name+'.json').read_text(encoding='utf8'))

def render():
    main,extra,ret,times = map(read,('analysis','extra-analysis','retrieval','times'))
    scores = main['domains']
    for d,groups in scores.items():
        for m,a in groups.items():
            a['ms'] = 1000*median(sum(r['methods'][m][k] for k in ('encode','fit','read'))
                                  for r in times if r['domain']==d)
    def shrink(rows):
        return [{k:v for k,v in row.items() if k in ('rule','domain','control','mean','ci90')} for row in rows]
    labels = ['Фрагменты текста','MiniLM','Смешанная оценка','MiniLM + MaleCNS','MiniLM + перестановка']
    words = [[i,name,r['top'],r['correct'],r['false'],('%.3f'%(r['bytes']/1048576)).replace('.',',')]
             for i,(name,r) in enumerate(zip(labels,ret['test']['methods'].values()))]
    payload = dict(main=shrink(main['contrasts']),extra=shrink(extra['contrasts']),scores=scores,words=words)
    return Path('template.html').read_text(encoding='utf8').replace('/*DATA*/',json.dumps(payload))

if __name__=='__main__':
    Path('brain.html').write_text(render(),encoding='utf8')

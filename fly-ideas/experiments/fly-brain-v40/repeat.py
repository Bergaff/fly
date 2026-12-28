"""Fresh reports and checkpoints on each invocation, with a --resume option."""
from study import DOMAINS, run, dataset
from analyze import export, dump
from extension import cross,analyze_cross
from retrieval import experiment
import json
from pathlib import Path
import tempfile
import argparse

parser = argparse.ArgumentParser()
parser.add_argument('--cache',type=Path,default=Path('local-runs/cache'))
parser.add_argument('--resume',type=Path,help='Existing checkpoint folder printed by this script')
args = parser.parse_args()
base = Path('local-runs')
base.mkdir(exist_ok=True)
root = args.cache
output = args.resume or Path(tempfile.mkdtemp(prefix='v40-',dir=base))
print(output,flush=True)
run(root,output)
dest = Path(tempfile.mkdtemp(prefix='reports-',dir=output))
summary = export(output,dest)
published = json.loads(Path('runs.json').read_text())
actual = json.loads((dest/'runs.json').read_text())
lines = ['FlyBrain 4.0','Потоки с совпадающими результатами и выборками: '+str(sum(a==b for a,b in zip(published,actual)))+'/144',
         'Основной критерий эквивалентности ±2 п. п.: '+('пройден' if summary['joint']['2'] else 'не пройден')]
for d,v in summary['domains'].items():
    lines.append(d+'  '+', '.join(k+' %.2f%%'%v[k]['final'] for k in ('real','swap','free','slda','hopfield')))
report = dest/'report.txt'
report.write_text('\n'.join(lines),encoding='utf-8-sig')
print('Sensitivity',flush=True)
records = []
for i,d in enumerate(DOMAINS):
    data = dataset(root,d)
    for j in range(48):
        seed = 1400001+100000*i+997*j
        path = output/f'cross-{d}-{seed}.json'
        if not path.exists():
            tmp = path.with_suffix('.tmp')
            tmp.write_text(json.dumps(dict(domain=d,**cross(data,seed))))
            tmp.replace(path)
        records.append(json.loads(path.read_text()))
        if j%12==11:
            print(d,j+1,flush=True)
extra = analyze_cross(records)
dump(dest/'extra.json',records)
dump(dest/'extra-analysis.json',extra)
other = json.loads(Path('extra.json').read_text())
lines.append('Совпало дополнительных потоков: '+str(sum(a==b for a,b in zip(other,records)))+'/144')
lines.append('Дополнительная серия ±2 п. п.: '+str(extra['joint']))
report.write_text('\n'.join(lines),encoding='utf-8-sig')
print('MiniLM',flush=True)
text = experiment(root)
dump(dest/'retrieval.json',text)
text = json.loads((dest/'retrieval.json').read_text())
orig = json.loads(Path('retrieval.json').read_text())
for name,r in text['test']['methods'].items():
    lines.append(f"{name}   {r['correct']}/64   ложные ответы {r['false']}/64")
    if any(r[k]!=orig['test']['methods'][name][k] for k in ['correct','wrong','false','top','threshold']):
        lines.append('Есть отличия от опубликованной проверки поиска.')
report.write_text('\n'.join(lines),encoding='utf-8-sig')
print(*lines,report,sep='\n')

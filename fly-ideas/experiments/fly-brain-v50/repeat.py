"""One-click runner with per-stream checkpoints and a readable report."""
import argparse
import tempfile
from run import run, Path, json, HERE
from analyze import write
from followup import save

if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--cache',type=Path,default=HERE/'local-runs'/'cache')
    p.add_argument('--folder',type=Path,default=HERE/'local-runs'/'checkpoints')
    p.add_argument('--new',action='store_true')
    a = p.parse_args()
    base = HERE/'local-runs'
    base.mkdir(exist_ok=True)
    folder = Path(tempfile.mkdtemp(prefix='fresh-',dir=base)) if a.new else a.folder
    print(folder,flush=True)
    run(a.cache,folder)
    dest = Path(tempfile.mkdtemp(prefix='report-',dir=base))
    s = write(folder,dest)
    ref = json.loads((HERE/'runs.json').read_text())
    actual = json.loads((dest/'runs.json').read_text())
    lines = ['FlyBrain 5.0', 'Совпало потоков с опубликованными данными: '+str(sum(a==b for a,b in zip(ref,actual)))+'/360',
             'Критерий улучшения: '+('выполнен' if s['pass'] else 'не выполнен')]
    for mode in ('balanced','skew'):
        lines.append('По 20 примеров' if mode=='balanced' else 'Дисбаланс 24 и 8')
        for d,table in s[mode]['tables'].items():
            lines.append('%s   16: %.2f%%   полная: %.2f%%'%(d,table['000']['final'],table['111']['final']))
        r = s[mode]['effects']['primary']['final']
        lines.append('Разность %+.2f п. п., 95%% [%+.2f, %+.2f]'%(r['mean'],*r['ci']))
    (dest/'report.txt').write_text('\n'.join(lines),encoding='utf-8-sig')
    extra = save(a.cache,dest)
    ref_extra = json.loads((HERE/'followup.json').read_text())
    actual_extra = json.loads((dest/'followup.json').read_text())
    lines.append('Дополнительные потоки: совпало '+str(sum(a==b for a,b in zip(ref_extra,actual_extra)))+'/160')
    lines.append('Адаптивное число против 64 с приоритетом: %+.2f п. п.'%extra['final']['110-h64']['mean'])
    (dest/'report.txt').write_text('\n'.join(lines),encoding='utf-8-sig')
    print(*lines,dest/'report.txt',sep='\n')

"""Resume completed streams and write an individual comparison to a fresh folder."""
from run import run, Path, HERE
from analyze6 import write
from verify import read, validate
import tempfile
import argparse

if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--cache',type=Path,default=HERE/'local-runs/cache')
    p.add_argument('--folder',type=Path,default=HERE/'local-runs/checkpoints')
    p.add_argument('--new',action='store_true')
    a = p.parse_args()
    base = HERE/'local-runs'
    base.mkdir(exist_ok=True)
    folder = Path(tempfile.mkdtemp(prefix='fresh-',dir=base)) if a.new else a.folder
    print(folder,flush=True)
    run(a.cache,folder)
    dest = Path(tempfile.mkdtemp(prefix='report-',dir=base))
    result = write(folder,dest)
    rows = read('runs',dest)
    validate(rows,result,read('examples',dest))
    count = sum(x==y for x,y in zip(read('runs'),rows))
    lines = ['FlyBrain 6.0',f'Полностью совпало потоков с эталоном: {count}/432',
             'Критерий улучшения: '+('выполнен' if result['pass'] else 'не выполнен')]
    for mode in ('balanced','skew'):
        lines.append('По 20 примеров' if mode=='balanced' else 'Дисбаланс 24 и 8')
        for d,t in result[mode]['tables'].items():
            lines.append('%s   сразу %.2f%%   пауза %.2f%%   те же записи позже %.2f%%' % (
                d,t['instant']['final'],t['sleep']['final'],t['locked']['final']))
        r = result[mode]['effects']['sleep-instant']['final']
        lines.append('Пауза минус немедленный повтор %+.2f п. п., 95%% [%+.2f, %+.2f]'%(r['mean'],*r['ci']))
    (dest/'report.txt').write_text('\n'.join(lines),encoding='utf-8-sig')
    print(*lines,dest/'report.txt',sep='\n')

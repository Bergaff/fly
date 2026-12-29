from inputs6 import HERE, DOMAINS, COUNTS, seeds, dataset, connect, Path, json, digest
from study6 import trial
import argparse


def signature():
    return digest([(HERE/f).read_text(encoding='utf8') for f in ('inputs6.py','study6.py','run.py')])


def checkpoint(file,sig):
    record = json.loads(file.read_text())
    if record['code']!=sig or digest([record['data'],record['example']])!=record['checksum']:
        raise ValueError(f'Checkpoint mismatch: {file}')
    return record


def run(cache,folder):
    folder.mkdir(exist_ok=True,parents=True)
    real,_ = connect('real',0)
    sig = signature()
    for name in DOMAINS:
        data = dataset(cache,name)
        for mode in COUNTS:
            for j,seed in enumerate(seeds(name,mode)):
                file = folder/f'{seed}.json'
                if file.exists():
                    row = checkpoint(file,sig)['data']
                    assert row['seed']==seed and row['domain']==name and row['mode']==mode
                else:
                    row,times,example = trial(data,name,mode,seed,real,j==0)
                    item = dict(code=sig,data=row,example=example,times=times,checksum=digest([row,example]))
                    temp = file.with_suffix('.tmp')
                    temp.write_text(json.dumps(item,separators=(',',':'),allow_nan=False))
                    temp.replace(file)
                if j%12==11:
                    print(name,mode,j+1,flush=True)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--cache',type=Path,default=HERE/'local-runs/cache')
    p.add_argument('--folder',type=Path,default=HERE/'local-runs/first')
    args = p.parse_args()
    run(args.cache,args.folder)

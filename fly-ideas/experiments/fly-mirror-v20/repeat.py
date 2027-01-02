"""Recompute in a private directory. Only matching results count as completed."""
from pathlib import Path
from tempfile import mkdtemp
import argparse
import subprocess
import sys
import os
from verify import BASE,read,check


def run(*args):
    print(Path(args[0]).name, *args[1:],flush=True)
    subprocess.run([sys.executable,*args],check=True,cwd=BASE)


def repeat(root,graph,cache):
    root.mkdir(exist_ok=True,parents=True)
    cache.mkdir(exist_ok=True,parents=True)
    run('fetch.py',cache,'--senders')
    if not (graph/'graph.npz').exists():
        # Raw MaleCNS files are supplied by the user. Work in a fresh directory.
        dest=Path(mkdtemp(prefix='graph-',dir=root))
        run('../male-song/prepare.py',graph,dest)
        graph=dest
        print('Graph built in',graph,flush=True)
    from model import setup
    setup(graph)
    jobs=[(['flies.csv','physiology.json'],['physiology.py',cache,'@']),
          (['hearing.csv'],['hearing.py','@/hearing.csv']),
          (['runs.json.gz'],['model.py',graph,'@/runs.json.gz'])]
    for name in ['follow','follow-full','playback','extended','resolved']:
        file=name+'.json'
        first=name.startswith('follow')
        cmd=['follow.py',graph] if first else ['playback.py',graph,cache]
        cmd.append('@/'+file)
        if name in ('follow-full','resolved'):
            cmd.append('--resolve')
        if name=='extended':
            cmd.append('--extended')
        jobs.append(([file],cmd))
    for sender in (1,3,4,5,9):
        jobs.append(([f'fly{sender}.json'],['transfer.py',graph,cache,'@',str(sender)]))
    for names,cmd in jobs:
        if (root/'STOP').exists():
            print('Paused before',names)
            return
        missing=[]
        for name in names:
            if (root/name).exists():
                if read(name,root)!=read(name):
                    raise ValueError(f'Unexpected file {root/name}. Choose a fresh --out.')
            else:
                missing.append(name)
        if missing:
            tmp=Path(mkdtemp(dir=root,prefix='step-'))
            run(*(str(tmp)+a[1:] if isinstance(a,str) and a.startswith('@') else a for a in cmd))
            for name in names:
                if read(name,tmp)!=read(name):
                    raise ValueError(f'Result differs from reference. Inspect {tmp/name}')
            for name in missing:
                with (root/name).open('xb') as f:
                    f.write((tmp/name).read_bytes())
    check(root)


if __name__=='__main__':
    if not __debug__:
        sys.exit('Do not disable assertions')
    parser=argparse.ArgumentParser()
    for arg,default in [('out','local/results'),('graph','local/brain'),('cache','local/figshare')]:
        parser.add_argument('--'+arg,type=Path,default=Path(default))
    args=parser.parse_args()
    for name in ('OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','OMP_NUM_THREADS'):
        os.environ[name]='1'
    repeat(args.out.resolve(),args.graph.resolve(),args.cache.resolve())

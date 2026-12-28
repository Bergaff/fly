from study import run
from pathlib import Path
import argparse

if __name__=='__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--cache',type=Path,default=Path('local-runs/cache'))
    parser.add_argument('--out',type=Path,default=Path('local-runs/main'))
    args = parser.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    run(args.cache,args.out)

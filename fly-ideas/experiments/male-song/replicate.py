"""Non-overlapping next Sobol block. Same model, criteria and limits as primary."""
import hashlib
from pathlib import Path
import sys
import json
from scipy.stats import qmc
import sweep
import analyze
from prepare import sha

PRIMARY_SIGNATURE=sweep.signature
PRIMARY_TRIAL=sweep.trial


def extension():
    return qmc.Sobol(10,scramble=True,seed=sweep.SEED).random_base2(12)[2048:]


def trial(g,point,index):
    return PRIMARY_TRIAL(g,point,index+2048)


def signature(folder):
    return hashlib.sha256((PRIMARY_SIGNATURE(folder)+sha(Path(__file__))).encode()).hexdigest()


def main(folder,out,report):
    sweep.signature=analyze.signature=signature
    sweep.design=analyze.design=extension
    sweep.trial=trial
    sweep.run(folder,out,0,1,2048)
    if (out/'STOP').exists():
        return
    analyze.summarize(folder,out,report)


if __name__=='__main__':
    main(*map(Path,sys.argv[1:]))

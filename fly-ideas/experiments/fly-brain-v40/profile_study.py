"""Measure resident process memory for an entire trial, distinct from packed state."""
from study import trial, dataset, DOMAINS
from pathlib import Path
import json
import resource
import sys
import time
import platform

root = Path(sys.argv[1])
rows = []
for i,d in enumerate(DOMAINS):
    data = dataset(root,d)
    start = time.perf_counter()
    _,timings = trial(data,400001+100000*i)
    rows.append(dict(domain=d,wall=time.perf_counter()-start,methods=timings,
                     processPeakKiB=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss))
print(json.dumps(dict(system=platform.platform(),python=platform.python_version(),rows=rows)))

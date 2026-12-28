"""Offline cross-check of the published files. Only the Python standard library is needed."""
import json
import statistics as stats
from pathlib import Path
from math import sqrt,isclose
import hashlib
import csv

HERE = Path(__file__).resolve().parent
T90 = 1.6779267216418605  # two-sided 90% interval, df = 47


def check(ok,message):
    if not ok:
        raise ValueError(message)


def read(name,root=HERE):
    return json.loads((root/(name+'.json')).read_text(encoding='utf8'))


def close(x,y):
    check(isclose(x,y,abs_tol=1e-7),f'{x} vs {y}')


def verify_streams(extra=False,root=HERE):
    rows = read('extra' if extra else 'runs',root)
    summary = read('extra-analysis' if extra else 'analysis',root)
    check(len(rows)==144,'stream count')
    if not extra:
        with (root/'scores.csv').open(encoding='utf8') as f:
            table = {(r['dataset'],r['method']):r for r in csv.DictReader(f)}
        check(len(table)==51,'table')
    for i,domain in enumerate(('pen','letter','har')):
        group = [r for r in rows if r['domain']==domain]
        check([r['seed'] for r in group]==[400001+int(extra)*1000000+100000*i+997*j for j in range(48)],'seeds')
        n = 6 if i==2 else 10
        scores = {}
        for r in group:
            trace = r['trace']
            check(len(set(trace['classes']))==n,'classes')
            check(len(set(trace['cal']+trace['train']))==25*n,'calibration overlap')
            check(len(set(trace['test']))==32*n,'test duplicates')
            check(len(r['scores'])==(12 if extra else 17),'methods')
            for m,result in r['scores'].items():
                a = result if extra else result['hits']
                if not extra:
                    check(result['bytes']<=512*1024,'budget')
                check(len(a)==n//2 and all(len(b)==j+1 and all(0<=v<=64 for v in b) for j,b in enumerate(a)),'blocks')
                scores.setdefault(m,[]).append(sum(a[-1])*100/(32*n))
        for m,v in scores.items():
            entry = summary['means'][domain][m] if extra else summary['domains'][domain][m]['final']
            close(stats.mean(v),entry)
            if not extra:
                close(round(stats.mean(v),6),float(table[domain,m]['final_pct']))
        for r in summary['contrasts']:
            if r['domain']!=domain:
                continue
            suffix = '_'+r['rule'] if extra else ''
            differences = [a-b for a,b in zip(scores['real'+suffix],scores[r['control']+suffix])]
            mean = stats.mean(differences)
            radius = T90*stats.stdev(differences)/sqrt(len(differences))
            close(mean,r['mean'])
            close(mean-radius,r['ci90'][0])
            close(mean+radius,r['ci90'][1])
            check((abs(mean)+radius<2)==r['equivalent'],'TOST')
    check(len(summary['contrasts'])==(24 if extra else 6),'contrasts')
    if extra:
        for rule,passed in summary['joint'].items():
            check(all(r['equivalent'] for r in summary['contrasts'] if r['rule']==rule)==passed,'extension joint')
    else:
        for margin,passed in summary['joint'].items():
            check(all(max(map(abs,r['ci90']))<int(margin) for r in summary['contrasts'])==passed,'joint')


def verify_text(root=HERE):
    data = read('retrieval',root)
    n = data['n']
    check(n==64 and len(set(data['train']['ids']+data['test']['ids']))==4*n,'pair IDs')
    for m,dev in data['train']['methods'].items():
        for group in ('train','test'):
            r = data[group]['methods'][m]
            check(r['threshold']==dev['threshold'] and r['bytes']<=160*1024**2,'test settings')
            t,g = r['threshold']
            ok = [s>=t and d>=g and d>1e-8 for s,d in zip(r['score'],r['gap'])]
            check(len(ok)==2*n,'retrieval lengths')
            check(r['correct']==sum(ok[j] and r['first'][j]==j for j in range(n)),'positive retrieval')
            check(r['false']==sum(ok[n:]),'false accepts')
            check(r['top']==sum(r['first'][j]==j and r['gap'][j]>1e-8 for j in range(n)),'top 1')
        check(dev['false']/n<=0.05,'development cap')


if __name__=='__main__':
    for name,digest in read('checksums').items():
        data = (HERE/name).read_bytes()
        if not name.endswith('.pdf'):
            data = data.replace(b'\r\n',b'\n')
        check(hashlib.sha256(data).hexdigest()==digest,name)
    verify_streams()
    verify_streams(True)
    verify_text()
    print('OK: 288 streams, 30 wiring comparisons, 5 retrieval methods.')

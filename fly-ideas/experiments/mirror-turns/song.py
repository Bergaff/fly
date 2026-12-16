"""Exploratory MaleCNS v1.0 anatomical audit, without dynamics or training."""
import csv
import json
from pathlib import Path
from collections import Counter
import re
import sys
import numpy as np
import pyarrow.feather as pf
from screen import digest, FILES

ANNO = '2177e246113e4cfbf1e7772ec37c6da1955ff22e8063d0b1f833101f99a9a3b2'
EDGES = '9b3beab17bad5f618be3f2c02d3139a8d07b822565919c013f1e5506d93e604b'


def audit(folder):
    annotations, weights, female = [folder / k for k in (
        'male.feather','male-weights.feather','Supplemental_file1_neuron_annotations.tsv')]
    if (digest(annotations),digest(weights),digest(female)) != (ANNO,EDGES,FILES[female.name]):
        raise ValueError('Source file mismatch')
    with female.open(encoding='utf8') as f:
        dim = Counter(row['dimorphism'] for row in csv.DictReader(f,delimiter='\t')
                      if row['synonyms']=='Nojima 2021: pC2l')
    groups = {k: [] for k in ('aPN1','vPN1','pC2l','pC2m','pIP10','LC10a')}
    labels = {}
    records = pf.read_table(annotations, columns=['bodyId','type','synonyms'])
    for row in records.to_pylist():
        for key in groups:
            match = row['type']==key if key in ('pIP10','LC10a') else re.search(
                r'\b'+key+r'\b', row['synonyms'] or '')
            if match:
                groups[key].append(row['bodyId'])
                labels[row['bodyId']] = row['type']
    if not all(groups.values()) or len(labels)!=sum(map(len,groups.values())):
        raise ValueError('Empty or overlapping groups')
    graph = pf.read_table(weights, columns=['body_pre','body_post','weight'])
    pre,post,w = [c.to_numpy() for c in graph.columns]
    targets = groups['pC2l'] + groups['pC2m']
    # Keep only edges incident on a putative pC2 label in either direction.
    mask = np.isin(pre,targets) | np.isin(post,targets)
    pre,post,w = pre[mask],post[mask],w[mask]
    cells, summary = [], {}
    for group in ('pC2l','pC2m'):
        rows = []
        for i in sorted(groups[group]):
            row = dict(body_id=str(i), group=group, cell_type=labels[i])
            for k in ('aPN1','vPN1','LC10a','pIP10'):
                row['from_'+k] = int(w[(post==i) & np.isin(pre,groups[k])].sum())
            row['to_pIP10'] = int(w[(pre==i) & np.isin(post,groups['pIP10'])].sum())
            rows.append(row)
        summary[group] = {}
        for cutoff in (1,5,10):
            counts = Counter()
            for row in rows:
                for k,v in row.items():
                    if k.startswith(('from_', 'to_')):
                        counts[k] += int(v>=cutoff)
                ear = max(row['from_vPN1'],row['from_aPN1'])>=cutoff
                counts['auditory_in_and_pIP10_out'] += int(ear and row['to_pIP10']>=cutoff)
                counts['auditory_in_and_pIP10_in'] += int(ear and row['from_pIP10']>=cutoff)
                counts['LC10a_in_and_pIP10_out'] += int(
                    min(row['from_LC10a'],row['to_pIP10'])>=cutoff)
            summary[group][str(cutoff)] = dict(counts)
        cells.extend(rows)
    return dict(male_sha256=[ANNO,EDGES], male_annotations=len(records), edge_rows=len(graph),
                female_pC2l_labels=dim, group_sizes={k:len(v) for k,v in groups.items()},
                counts_at_group_weight_cutoffs=summary, cells=cells)


if __name__ == '__main__':
    print(json.dumps(audit(Path(sys.argv[1])), indent=2))

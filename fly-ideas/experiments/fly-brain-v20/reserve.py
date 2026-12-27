"""Generate disjoint test samples following EXTENSION.md."""
import json
from prepare import archive, subset

d, g = archive('digits'), archive('gas')
parts = {'digits': {'writers': subset(d,['tes'],168,True)},
         'gas': {'middle': subset(g,[6,7],256),'late': subset(g,[10],256)}}
with open('data.json') as f:
    main = json.load(f)
for task, splits in parts.items():
    seen = {v[3] for split in main[task].values() for cl in split for v in cl}
    for t, rows in splits.items():
        for i, cl in enumerate(rows):
            assert cl[:128] == main[task][t][i]
            rows[i] = cl[128:]
            for v in rows[i]:
                assert v[3] not in seen
                seen.add(v[3])
print(json.dumps(parts,separators=(',',':')))

'use strict';
const fs=require('node:fs');
const {aggregate}=require('./stats');
const {split}=require('./sample');
const report=require('./results.json');
const {d,hash}=split('ru');
const ru=report.sets.find(s=>s.lang==='ru');
if(hash!==ru.hash)throw Error('Different corpus');
const sample=ru.runs.find(r=>r.seed===601);
const thresholds=Object.fromEntries(Object.entries(sample.records).map(([m,v])=>[m,v.threshold]));
const groups={};
for(const lang of ['all','ru','en']) for(const seed of [0,601,701,809]) {
  const sums=aggregate(report,lang,seed);
  const extra=aggregate(require('./packed85.json'),lang,seed);
  sums.fly85=extra.fly;
  sums.shuffle85=extra.shuffle;
  groups[lang+seed]=Object.fromEntries(Object.entries(sums).map(([m,r])=>[m,{
    ...Object.fromEntries(['all','typo','cut','missing','clean'].map(k=>[k,
      [r[k].n,r[k].correct,r[k].wrong,r[k].refused]])),
    unseen:[r.novel,r.false]
  }]));
}
const data={groups,thresholds,keys:d.keys,labels:d.current,examples:d.queries.slice(0,20),newKey:d.unknown[0]};
const read=p=>fs.readFileSync(p,'utf8');
const lib=[read('../fly-memory/topology.js'),read('../fly-recall/recall.js'),read('codes.js')].join('\n');
const html=read('template.html')
 .replace('/*LIB*/',()=>lib)
 .replace('/*DATA*/',()=>JSON.stringify(data))
 .replace('/*GRAPH*/',()=>read('../fly-memory/graph.json').trim());
fs.writeFileSync(process.argv[2]||'compare.html',html);

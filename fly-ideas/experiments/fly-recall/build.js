'use strict';
const fs=require('node:fs');
const {dataset}=require('./run');
const {russian}=require('./data');
const {total}=require('./summarize');
const {methods}=require('./recall');
const read=f=>fs.readFileSync(f,'utf8');
const d=dataset(russian(),'ru',211);
const {runs}=require('./results.json');
const thresholds=runs.find(r=>r.lang==='ru'&&r.seed===211).thresholds;
const scores={};
for(const lang of ['ru','en','both']) {
  const subset=runs.filter(r=>lang==='both'||r.lang===lang);
  const t=total(subset);
  scores[lang]=Object.fromEntries(methods.map(m=>[m,[
    ...['typo','cut','missing','damaged'].map(k=>t[m][k].correct/t[m][k].n),
    t[m].falsePos/(2048*subset.length)
  ]]));
}
const meta={keys:d.keys,values:d.current,examples:d.queries.slice(0,20),unknown:d.unknown[0],thresholds,scores};
const out=read('page.template.html')
  .replace('/*LIB*/',()=>[read('../fly-memory/topology.js'),read('recall.js')].join('\n'))
  .replace('/*DATA*/',()=>JSON.stringify(meta))
  .replace('/*GRAPH*/',()=>read('../fly-memory/graph.json').trim());
fs.writeFileSync(process.argv[2]||'recall.html',out);

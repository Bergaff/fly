'use strict';
const fs=require('node:fs');
const {fresh}=require('./stream');
const {table,rows}=require('./stats');
const {keys}=fresh('ru');
const data={};
for(const name of ['results','followup','holdout']){
  const report=require('./'+name+'.json');
  for(const size of [32,128])for(const lang of ['all','ru','en'])for(const stage of ['main','again','typo']){
    const t=table(rows(report,size,lang),stage);
    data[[name,size,lang,stage]]=Object.fromEntries(Object.entries(t).map(([m,row])=>[m,
      ['old','edit','N','balanced','stale','overall','refused','B','D'].map(k=>row[k])]));
  }
}
const read=p=>fs.readFileSync(p,'utf8');
const lib=[read('../fly-memory/topology.js'),read('../fly-recall/recall.js'),read('learner.js'),read('correction.js')].join('\n');
const html=read('template.html')
 .replace('/*LIB*/',()=>lib)
 .replace('/*REPORT*/',()=>JSON.stringify(data))
 .replace('/*KEYS*/',()=>JSON.stringify(keys))
 .replace('/*GRAPH*/',()=>read('../fly-memory/graph.json').trim());
fs.writeFileSync(process.argv[2]||'learn.html',html);

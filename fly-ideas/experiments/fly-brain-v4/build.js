'use strict';
const fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
const lib=['../fly-memory/topology.js','../fly-recall/recall.js','../fly-brain/reader.js',
  '../fly-brain-v2/memory.js','../fly-brain-v3/banks.js','recall.js','dialogue.js','stats.js','demo.js']
  .map(read).join('\n');
const reports=['results','followup'].map(name=>require('./'+name+'.json').runs.map(run=>({
  models:Object.fromEntries(Object.entries(run.models).map(([k,v])=>[k,{groups:v.groups}]))
})));
const html=read('template.html').replace('/*LIB*/',()=>lib)
  .replace('/*GRAPH*/',()=>read('../fly-memory/graph.json').trim())
  .replace('/*READER*/',()=>read('../fly-brain-v2/extra.json').trim())
  .replace('/*LIMITS*/',()=>read('limits.json').trim())
  .replace('/*REPORT*/',()=>JSON.stringify(reports));
fs.writeFileSync(process.argv[2]||'brain.html',html);

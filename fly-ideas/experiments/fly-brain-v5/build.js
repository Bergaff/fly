'use strict';
const fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
const lib=['../fly-memory/topology.js','../fly-recall/recall.js','../fly-brain-v3/banks.js',
  'network.js','episodes.js','stats.js','demo.js'].map(read).join('\n');
const reports=['results','followup','pairs'].map(name=>require('./'+name+'.json').runs);
const html=read('template.html').replace('/*LIB*/',()=>lib)
  .replace('/*GRAPH*/',()=>read('../fly-memory/graph.json').trim())
  .replace('/*RECURRENT*/',()=>read('recurrent.json').trim())
  .replace('/*REPORT*/',()=>JSON.stringify(reports,(k,v)=>k==='answers'?undefined:v));
fs.writeFileSync(process.argv[2]||'brain.html',html);

'use strict';
const fs=require('node:fs');
const read=file=>fs.readFileSync(file,'utf8');
const lib=['../fly-memory/topology.js','../fly-recall/recall.js','../fly-plasticity/learner.js',
  '../fly-plasticity/correction.js','../fly-trust/policy.js','reader.js','brain.js','stats.js','demo.js']
  .map(read).join('\n');
const html=read('template.html').replace('/*LIB*/',()=>lib)
  .replace('/*GRAPH*/',()=>read('../fly-memory/graph.json').trim())
  .replace('/*READER*/',()=>read('reader.json').trim())
  .replace('/*REPORT*/',()=>read('results.json').trim());
fs.writeFileSync(process.argv[2]||'brain.html',html);

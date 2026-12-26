'use strict';
const fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
const lib=['../fly-memory/topology.js','../fly-recall/recall.js','../fly-plasticity/learner.js',
  '../fly-plasticity/correction.js','policy.js','stats.js'].map(read).join('\n');
const html=read('template.html').replace('/*LIB*/',()=>lib)
  .replace('/*GRAPH*/',()=>read('../fly-memory/graph.json').trim())
  .replace('/*REPORT*/',()=>read('results.json').trim());
fs.writeFileSync(process.argv[2]||'trust.html',html);

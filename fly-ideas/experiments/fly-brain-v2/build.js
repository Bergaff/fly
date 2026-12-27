'use strict';
const fs=require('node:fs');
const read=file=>fs.readFileSync(file,'utf8');
const lib=['../fly-memory/topology.js','../fly-recall/recall.js','../fly-plasticity/learner.js',
  '../fly-plasticity/correction.js','../fly-trust/policy.js','../fly-brain/reader.js','../fly-brain/brain.js','memory.js','stats.js','demo.js']
  .map(read).join('\n');
const html=read('template.html').replace('/*LIB*/',()=>lib)
  .replace('/*GRAPH*/',()=>read('../fly-memory/graph.json').trim())
  .replace('/*READER*/',()=>read('extra.json').trim())
  .replace('/*THRESHOLD*/',()=>String(require('./limits.json').real.score.threshold))
  .replace('/*REPORT*/',()=>read('followup.json').trim());
fs.writeFileSync(process.argv[2]||'brain.html',html);

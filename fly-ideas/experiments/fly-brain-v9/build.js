'use strict';
const fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
const lib=['../fly-memory/topology.js','../fly-recall/recall.js','../fly-brain-v3/banks.js',
  '../fly-brain-v5/network.js','../fly-brain-v6/task.js','../fly-brain-v6/memory.js',
  '../fly-brain-v8/task.js','../fly-brain-v8/memory.js','task.js','engine.js','stats.js','demo.js'].map(read).join('\n');
const summary=name=>JSON.stringify(require('./'+name+'.json').runs,(k,v)=>k==='codes'?undefined:v);
const {weights,seed,original}=require('./run').models[0];
const entries={LIB:lib,GRAPH:read('../fly-memory/graph.json').trim(),RECURRENT:read('../fly-brain-v5/recurrent.json').trim(),
  MODEL:JSON.stringify({seed,weights,original}),RESULTS:summary('results'),JOINT:summary('joint'),
  COST:JSON.stringify(require('./performance.json').reports)};
const html=read('template.html').replace(/\/\*([A-Z]+)\*\//g,(_,name)=>entries[name]);
fs.writeFileSync(process.argv[2]||'brain.html',html);

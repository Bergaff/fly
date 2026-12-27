'use strict';
const fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n');
const lib=['../fly-memory/topology.js','../fly-recall/recall.js','../fly-brain-v3/banks.js',
  '../fly-brain-v5/network.js','../fly-brain-v6/task.js','../fly-brain-v6/memory.js',
  '../fly-brain-v8/task.js','../fly-brain-v8/memory.js','generator.js','engine.js','demo.js']
  .map(f=>read(f).replace(/^module.exports=makeStress9;$/m,'')).join('\n');
const {main,paired,joint}=require('./analysis.json');
const entries={LIB:lib,TRACE:JSON.stringify(require("./trace.json").series),GRAPH:read('../fly-memory/graph.json').trim(),RECURRENT:read('../fly-brain-v5/recurrent.json').trim(),
  MODELS:JSON.stringify(require('../fly-brain-v9/run').models.map(({seed,weights})=>({seed,weights}))),
  LISTS:JSON.stringify(require('./lists.json')),REPORT:JSON.stringify({main,paired,joint}),
  COST:JSON.stringify(require('./performance.json').reports)};
const html=read('template.html').replace(/\/\*([A-Z]+)\*\//g,(_,name)=>entries[name]);
fs.writeFileSync(process.argv[2]||'brain.html',html);

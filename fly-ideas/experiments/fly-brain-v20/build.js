'use strict';
const fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n');
const {summary,differences,specific}=require('./analysis.json');
const {reports}=require('./performance.json');
const content={
  LIB:['../fly-memory/topology.js','study.js','demo.js'].map(read).join('\n'),
  DIGITS:JSON.stringify(require('./data.json').digits),
  GRAPH:read('../fly-memory/graph.json').trim(),RESULT:JSON.stringify({summary,differences,specific}),
  EXTRA:JSON.stringify(require('./additional.json')),COST:JSON.stringify(reports)};
const page=read('template.html').replace(/\/\*([A-Z]+)\*\//g,(_,name)=>content[name]);
fs.writeFileSync(process.argv[2]||'brain.html',page);

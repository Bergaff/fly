'use strict';
const fs=require('node:fs');
const read=file=>fs.readFileSync(file,'utf8');
const lib=['../fly-memory/topology.js','../fly-recall/recall.js','../fly-recall/data.js',
  '../fly-brain/reader.js','../fly-brain-v2/memory.js','banks.js','stream.js','stats.js','demo.js']
  .map(read).join('\n');
const html=read('template.html').replace('/*LIB*/',()=>lib)
  .replace('/*GRAPH*/',()=>read('../fly-memory/graph.json').trim())
  .replace('/*READER*/',()=>read('../fly-brain-v2/extra.json').trim())
  .replace('/*PLACES*/',()=>JSON.stringify(require('../fly-brain/stream').places))
  .replace('/*REPORT*/',()=>JSON.stringify([require('./results.json'),require('./extra.json')]));
fs.writeFileSync(process.argv[2]||'brain.html',html);

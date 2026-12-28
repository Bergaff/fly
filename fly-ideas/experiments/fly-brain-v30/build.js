'use strict';
const fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n');
const {selected,app}=require('./selection.json');
const report={...require('./analysis.json'),packed:require('./compact-summary.json')};
const entries={
  LIB:['../fly-memory/topology.js','../fly-brain-v20/study.js','memory.js','notebook.js','report-ui.js','app.js'].map(read).join('\n'),
  SETTINGS:JSON.stringify({app,selected}),REPORT:JSON.stringify(report),
  COST:JSON.stringify(require('./performance.json').reports)};
const page=read('template.html').replace(/\/\*([A-Z]+)\*\//g,(_,name)=>entries[name]);
fs.writeFileSync(process.argv[2]||'brain.html',page);

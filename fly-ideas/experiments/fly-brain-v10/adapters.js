'use strict';
// Keep 0.9 intact. Expose its two factories with a configurable vocabulary.
const fs=require('node:fs'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n');
function files(){
  const task=read('../fly-brain-v9/task.js').split("if(typeof module")[0]
    .replace('base,random32){','base,random32,names){').replace(/^  const names=.*\n/m,'');
  const engine=read('../fly-brain-v9/engine.js')
    .replace("  const task=require('./task'),top=", '  const top=')
    .replace('module.exports=makeLab(task,','module.exports=task=>makeLab(task,');
  const bench=read('../fly-brain-v9/benchmark.js').replace(
    /const \{models\}.*\nconst model=.*\n/,
    `const {models}=require('../fly-brain-v9/run');
const {task,bank}=require('./inputs');
const {prepare,modes}=require('./engine')(task(0));
const model=models[0],cases=bank(0,0).main.typo50,rooms=task(0).rooms;
`);
  return {'generator.js':task+'module.exports=makeStress9;\n','engine.js':engine,'benchmark.js':bench};
}
function verify(){
  for(const [name,source] of Object.entries(files()))assert.equal(read(name),source,name);
}
if(require.main===module){
  if(process.argv[2]==='--create')for(const [name,source] of Object.entries(files()))fs.writeFileSync(name,source,{flag:'wx'});
  verify();
}
module.exports={verify};

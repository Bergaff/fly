'use strict';
const {models,evaluate}=require('../fly-brain-v9/run');
const {methods,levels}=require('../fly-brain-v9/joint');
const {hash}=require('../fly-brain-v8/run');
const {task,bank,lists}=require('./inputs');
const {preflight}=require('./preflight');
const assert=require('node:assert/strict');
function trial(d,i){
  const model=models[i],{main,joint,record}=bank(d,i);
  const weights=hash([model.weights,model.original]);
  const {modes,prepare}=require('./engine')(task(d));
  const result={d,seed:model.seed,weights,inputs:hash(record),main:{},joint:{}};
  for(const m of Object.keys(modes)){
    const prepared=prepare(model,m),cache=new Map();
    for(const [c,ps] of Object.entries(main)){
      (result.main[c]??={})[m]=evaluate(prepared,c,ps,cache).codes;
    }
    if(methods.includes(m))for(const c of levels)for(const flag of [false,true]){
      const env={room:()=>prepared.room(c,flag)};
      (result.joint[c]??={})[m+(flag?'Safe':'')]=evaluate(env,c,joint,cache).codes;
    }
  }
  assert.equal(weights,hash([model.weights,model.original]));
  console.error('list',d+1,model.seed,'OK');
  return result;
}
if(require.main===module){
  preflight();
  const runs=lists.flatMap((_,d)=>models.map((_,i)=>trial(d,i)));
  console.log(JSON.stringify({manifest:hash(require('./manifest.json')),runs}));
}

'use strict';
// Post hoc check on previously seen test streams. No refit or new examples.
const {setup,predict}=require('./memory');
const {hard}=require('./stress');
const {pairs,lengths,lists,valid}=require('./task');
const {score,hash}=require('./run');
const assert=require('node:assert/strict');
const results=require('./results.json').runs;
const runs=require('./models.json').runs.map((model,index)=>{
  const cases={};
  let minWrite=1,maxIgnore=0;
  for(const list of Object.keys(lists)){
    const env=setup(model,list),net=hard(env);
    env.g.forEach((row,s)=>row.forEach((v,a)=>{
      if(valid([s,a]))minWrite=Math.min(minWrite,v);
      else maxIgnore=Math.max(maxIgnore,v);
    }));
    const group=cases[list]={};
    for(const length of lengths){
      const samples=pairs(model.seed,list,length);
      assert.equal(hash(samples),results[index].cases[list][length].hash);
      const answers=samples.map(p=>[predict(net,p.hold),predict(net,p.change)]);
      group[length]=score(samples,answers);
    }
  }
  return {seed:model.seed,minWrite,maxIgnore,cases};
});
console.log(JSON.stringify({runs}));

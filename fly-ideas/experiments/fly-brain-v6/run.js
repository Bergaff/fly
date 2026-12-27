'use strict';
const {createHash}=require('node:crypto');
const {pairs,lengths,lists}=require('./task');
const {modes,setup,network,predict}=require('./memory');
const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
function score(samples,answers){
  const r={n:samples.length,hold:0,change:0,both:0,falseWrite:0,stale:0,refused:0};
  samples.forEach(({first,next},i)=>{
    const [a,b]=answers[i];
    r.hold+=+(a===first);r.change+=+(b===next);
    r.both+=+(a===first&&b===next);r.falseWrite+=+(a===next);r.stale+=+(b===first);
    r.refused+=+(a===-1)+ +(b===-1);
  });
  return r;
}
function trial(model){
  const {seed}=model,weights=hash(model.weights),cases={};
  for(const list of Object.keys(lists)){
    const env=setup(model,list),group=cases[list]={};
    for(const length of lengths){
      const samples=pairs(seed,list,length);
      const result=group[length]={hash:hash(samples),models:{}};
      for(const mode of modes){
        const net=network(mode,env);
        const answers=samples.map(p=>[predict(net,p.hold),predict(net,p.change)]);
        result.models[mode]={...score(samples,answers),answers};
      }
    }
  }
  if(hash(model.weights)!==weights)throw Error('Weights changed');
  console.error(seed,'tested');
  return {seed,weights,cases};
}
if(require.main===module){
  const {runs}=require('./models.json');
  console.log(JSON.stringify({node:process.version,runs:runs.map(trial)}));
}
module.exports={hash,score,trial};

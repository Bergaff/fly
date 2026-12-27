'use strict';
const {createHash}=require('node:crypto');
const {pairs,settings}=require('./shifts');
const {modes,setup,network,predict}=require('./memory');
const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
function score(samples,answers){
  const r={n:samples.length,perfect:0,hold:0,change:0,others:0,spill:0,correct:0,
    falseWrite:0,stale:0,cross:0,refused:0,other:0,byTarget:[0,0,0]};
  samples.forEach(({target:t,before,after},i)=>{
    const [a,b]=answers[i];
    const hold=a[t]===before[t],change=b[t]===after[t];
    const others=before.every((v,q)=>q===t||(a[q]===v&&b[q]===v));
    r.hold+=+hold;r.change+=+change;r.others+=+others;
    r.spill+=+a.some((v,q)=>q!==t&&v!==b[q]);
    if(hold&&change&&others){r.perfect++;r.byTarget[t]++;}
    for(const [actual,truth,isChange] of [[a,before,false],[b,after,true]]){
      actual.forEach((v,q)=>{
        if(v===truth[q])r.correct++;
        else if(v===-1)r.refused++;
        else if(q===t&&!isChange&&v===after[t])r.falseWrite++;
        else if(q===t&&isChange&&v===before[t])r.stale++;
        else if(truth.includes(v))r.cross++;
        else r.other++;
      });
    }
  });
  return r;
}
function trial(model){
  const {seed}=model,weights=hash(model.weights),cases={};
  for(const [list,lengths] of Object.entries(settings)){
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

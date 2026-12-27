'use strict';
const {hash,score}=require('../fly-brain-v8/run');
const {scenarios,conditions}=require('./task');
const {modes,available,prepare}=require('./engine');
const trained=require('./models.json').runs;
const original=require('../fly-brain-v8/models.json').runs;
const models=trained.map((r,i)=>{
  if(r.seed!==original[i].seed||r.dataHash!==original[i].dataHash)throw Error('Training data mismatch');
  return {...r,original:original[i].weights.split};
});
function replay(net,p,k,cache){
  net.reset(p.noiseSeed);
  let i=0;
  return p.ends.map(end=>{
    while(i<end)net.step(p.streams[k][i++],cache);
    return [net.read(0),net.read(1),net.read(2)];
  });
}
function evaluate(prepared,c,ps,cache){
  const net=prepared.room(c);
  const rows=ps.map(p=>({answers:[replay(net,p,0,cache),replay(net,p,1,cache)]}));
  const codes=rows.map(r=>r.answers.flat(2).map(i=>i<0?'-':String(i)).join(''));
  return {...score(ps,rows),codes};
}
function trial(model){
  const {seed}=model,weights=hash([model.weights,model.original]),cases={};
  const data=Object.fromEntries(conditions.map(c=>[c,scenarios(seed,c)]));
  for(const c of conditions)cases[c]={hash:hash(data[c]),models:{}};
  for(const mode of Object.keys(modes)){
    const prepared=prepare(model,mode),cache=new Map();
    for(const c of conditions)if(available(mode,c))cases[c].models[mode]=evaluate(prepared,c,data[c],cache);
  }
  if(hash([model.weights,model.original])!==weights)throw Error('Changed weights');
  console.error(seed,'done');
  return {seed,weights,cases};
}
if(require.main===module)console.log(JSON.stringify({node:process.version,runs:models.map(trial)}));
module.exports={models,replay,evaluate,trial};

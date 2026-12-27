'use strict';
const {models,evaluate}=require('./run');
const {prepare}=require('./engine'),{scenarios}=require('./task');
const {hash,truth}=require('../fly-brain-v8/run');
const methods=['grams','alpn','perm','full'],levels=['clean','noise001','noise05'];
function ideal(p){
  return [truth(p,false),truth(p,true)].flat(2).join('');
}
function trial(model){
  const ps=scenarios(model.seed,'typo50',1);
  const cases=Object.fromEntries(levels.map(c=>[c,{models:{}}]));
  for(const m of methods){
    const env=prepare(model,m),cache=new Map();
    for(const c of levels)for(const flag of [false,true]){
      const key=m+(flag?'Safe':'');
      const r=evaluate({room:()=>env.room(c,flag)},c,ps,cache);
      const base=cases.clean.models[key]||r;
      r.lost=0;r.recovered=0;
      ps.forEach((p,i)=>{
        const correct=ideal(p);
        const a=base.codes[i]===correct,b=r.codes[i]===correct;
        r.lost+=+(a&&!b);r.recovered+=+(!a&&b);
      });
      cases[c].models[key]=r;
    }
  }
  console.error(model.seed,'done');
  return {seed:model.seed,hash:hash(ps),cases};
}
if(require.main===module)console.log(JSON.stringify({runs:models.map(trial)}));
module.exports={methods,levels,ideal,trial};

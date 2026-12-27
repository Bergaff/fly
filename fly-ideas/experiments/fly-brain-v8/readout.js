'use strict';
// This reader is valid only for a binary gate and noiseless dynamics.
function zeroReader(net,choose){
  function read(q){
    if(!net.activity(q).some(v=>v!==0))return 8;
    return choose(net.logits(q).slice(0,8));
  }
  return {...net,read};
}
if(typeof module!=='undefined'){
  const task=require('./task'),{setup,network}=require('./memory');
  const {winner}=require('../fly-brain-v6/memory');
  const {replay,score,hash}=require('./run');
  const names=['Алиса','Диана','Полина','Лидия','Наталья','Ксения','Тамара','Раиса'];
  const modes=['zero','full','shuffle','passive','rounded','split'];
  function fresh(model){
    task.lists.fresh=names;
    try{return setup(model,'fresh');}
    finally{delete task.lists.fresh;}
  }
  function trial(model){
    const env=fresh(model),seed=model.seed,weights=hash(model.weights),cases={};
    for(const d of [24,60]){
      const ps=task.pairs(seed+400000,d),models={};
      const baselineRows=[];
      for(const m of modes){
        if(m==='full')continue;
        const raw=network(m==='zero'?'full':m,env);
        const net=['zero','shuffle','passive'].includes(m)?zeroReader(raw,winner):raw;
        const rows=ps.map(p=>{
          const baseline=[];
          const answers=[false,true].map(remove=>{
            const old=[];
            // Both readers see precisely the same state on every checkpoint.
            const dual={...net,read(q){
              if(q===0)old.push([]);
              old.at(-1).push(raw.read(q));
              return net.read(q);
            }};
            const row=replay(m==='zero'?dual:net,p,remove);
            if(m==='zero')baseline.push(old);
            return row.answers;
          });
          if(m==='zero')baselineRows.push({answers:baseline});
          return {answers};
        });
        models[m]={...score(ps,rows),rows};
      }
      models.full={...score(ps,baselineRows),rows:baselineRows};
      cases[d]={hash:hash(ps),models};
    }
    if(hash(model.weights)!==weights)throw Error('Weights changed');
    console.error(seed,'checked');
    return {seed,weights,cases};
  }
  module.exports={names,zeroReader,modes,fresh,trial};
  if(require.main===module){
    const {runs}=require('./models.json');
    console.log(JSON.stringify({names,runs:runs.map(trial)}));
  }
}

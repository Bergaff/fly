'use strict';
function filtered(env){
  return {...env,gates:env.gates.map(row=>row.map(g=>g.map(v=>v<.5?0:v)))};
}
if(typeof module!=='undefined'){
  const task=require('./shifts');
  const {setup,network,predict}=require('./memory');
  const {score,hash}=require('./run');
  const names=['Алиса','Диана','Полина','Лидия','Наталья','Ксения','Тамара','Раиса'];
  function fresh(model){
    task.lists.fresh=names;
    try{return setup(model,'fresh');}
    finally{delete task.lists.fresh;}
  }
  function testPair(p,answer){
    return p.before.every((v,i)=>answer[0][i]===v&&answer[1][i]===p.after[i]);
  }
  function trial(model){
    const env=fresh(model),seed=model.seed,weights=hash(model.weights);
    const cases={fresh:{}};
    for(const n of [24,60]){
      const samples=task.pairs(seed+400000,'fresh',n),models={};
      for(const mode of ['full','filtered','hard']){
        const net=mode==='filtered'?network('full',filtered(env)):network(mode,env);
        const answers=samples.map(p=>[predict(net,p.hold),predict(net,p.change)]);
        models[mode]={...score(samples,answers),answers};
      }
      const fixed=[],lost=[];
      samples.forEach((p,i)=>{
        const old=testPair(p,models.full.answers[i]),now=testPair(p,models.filtered.answers[i]);
        if(old!==now)(now?fixed:lost).push(i);
      });
      cases.fresh[n]={hash:hash(samples),models,fixed,lost};
    }
    if(hash(model.weights)!==weights)throw Error('Weights changed');
    console.error(seed,'checked');
    return {seed,weights,cases};
  }
  module.exports={names,filtered,testPair,fresh};
  if(require.main===module){
    const {runs}=require('./models.json');
    const net=network('full',filtered(setup(runs[0],'novel')));
    const p=task.pairs(7103,'novel',24)[44];
    const example=[predict(net,p.hold),predict(net,p.change)];
    console.log(JSON.stringify({names,example,runs:runs.map(trial)}));
  }
}

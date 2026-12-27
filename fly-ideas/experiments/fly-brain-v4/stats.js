'use strict';
function pooled(runs,kind,groups){
  const out={};
  for(const run of runs)for(const name of groups){
    const t=run.models[kind].groups[name];
    for(const [k,v] of Object.entries(t))out[k]=(out[k]||0)+v;
  }
  return out;
}
if(typeof module!=='undefined'){
  module.exports={pooled};
  if(require.main===module){
    const {runs,load}=require('./results.json'),{noisy}=require('./stream');
    const names=Object.keys(runs[0].models);
    console.log('Correct responses',names);
    for(const g of Object.keys(runs[0].models.real.groups))
      console.log(g,...names.map(k=>pooled(runs,k,[g]).correct));
    console.log('Noisy correct, wrong, per run. Novel answers. Bytes');
    for(const k of names){
      const a=pooled(runs,k,noisy);
      console.log(k,a.correct,a.wrong,runs.map(r=>pooled([r],k,noisy).correct),runs.map(r=>r.models[k].groups.novel.answer),runs[0].models[k].bytes);
    }
    console.log(load);
  }
}

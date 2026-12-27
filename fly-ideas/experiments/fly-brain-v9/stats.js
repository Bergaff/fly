'use strict';
function pooled(runs,c,m){
  const total={};
  for(const r of runs){
    const row=r.cases[c].models[m];
    if(!row)return null;
    for(const [k,v] of Object.entries(row))if(typeof v==='number')total[k]=(total[k]||0)+v;
  }
  return total;
}
if(typeof module!=='undefined'){
  module.exports={pooled};
  if(require.main===module){
    const {runs}=require('./results.json'),{modes}=require('./engine'),{conditions}=require('./task');
    console.log('mode',conditions.join(' '),'| typo50 correct ghost missing wrong refused | pairs by seed');
    for(const m of Object.keys(modes)){
      const r=pooled(runs,'typo50',m);
      console.log(m,conditions.map(c=>pooled(runs,c,m)?.perfect??'-').join(' '),'|',
        r.correct,r.ghost,r.missing,r.wrong,r.refused,'|',runs.map(t=>t.cases.typo50.models[m].perfect).join(' '));
    }
  }
}

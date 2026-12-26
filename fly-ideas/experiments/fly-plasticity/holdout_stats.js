'use strict';
const {compare}=require('./compare');
const {table,rows}=require('./stats');
function audit(d,classes,layout) {
  const group=rows(d,classes);
  const a=layout+'_plain',b=layout+'_suppress';
  const totals={};
  for(const name of ['old','edit','new']) {
    totals[name]={};
    for(const k of ['fixed','lost','both','neither'])
      totals[name][k]=group.reduce((v,r)=>v+r.paired[layout][name][k],0);
  }
  return {totals,gains:compare(group,a,b)};
}
if(require.main===module){
  const d=require('./holdout.json');
  for(const n of [32,128]){
    const all=rows(d,n),t=table(all),r=table(all,'again');
    console.log(n,'old edit N balanced stale overall again-edit again-stale initial | stale counts');
    for(const [k,s] of Object.entries(t)){
      const errors=all.reduce((a,x)=>a+x.models[k].rounds[3].C.previous+x.models[k].rounds[3].D.previous,0);
      console.log(k,...[s.old,s.edit,s.N,s.balanced,s.stale,s.overall,r[k].edit,r[k].stale,r[k].initial].map(v=>v.toFixed(2)),errors);
    }
    for(const layout of ['real','shuffle']) console.log(layout,audit(d,n,layout));
    for(const item of all) console.log(item.seed,...Object.values(table([item])).map(s=>s.balanced.toFixed(2)+'/'+s.stale.toFixed(2)));
  }
}
module.exports={audit};

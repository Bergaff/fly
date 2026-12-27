'use strict';
function pooled(runs,list,length,mode){
  const total={byTarget:[0,0,0]};
  for(const r of runs){
    const row=r.cases[list][length].models[mode];
    for(const [k,v] of Object.entries(row))if(typeof v==='number')total[k]=(total[k]||0)+v;
    row.byTarget.forEach((v,i)=>total.byTarget[i]+=v);
  }
  return total;
}
if(typeof module!=='undefined'){
  module.exports={pooled};
  if(require.main===module){
    const {runs}=require('./results.json'),{modes}=require('./memory');
    for(const mode of modes){
      const series=[pooled(runs,'known',24,mode).perfect,...[12,24,60].map(n=>pooled(runs,'novel',n,mode).perfect)];
      const r=pooled(runs,'novel',24,mode);
      console.log(mode,series.join(' '),JSON.stringify(r),
        runs.map(x=>x.cases.novel[24].models[mode].perfect).join(' '));
    }
  }
}

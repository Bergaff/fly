'use strict';
function pooled(runs,list,length,mode){
  const total={};
  for(const r of runs){
    const row=r.cases[list][length].models[mode];
    for(const [k,v] of Object.entries(row))if(typeof v==='number')total[k]=(total[k]||0)+v;
  }
  return total;
}
if(typeof module!=='undefined'){
  module.exports={pooled};
  if(require.main===module){
    const {runs}=require('./results.json'),{modes}=require('./memory');
    for(const mode of modes){
      const series=['known','novel'].flatMap(list=>[12,24,64].map(n=>pooled(runs,list,n,mode).both));
      const r=pooled(runs,'novel',24,mode);
      console.log(mode,series.join(' '),JSON.stringify(r),
        runs.map(x=>x.cases.novel[24].models[mode].both).join(' '));
    }
  }
}

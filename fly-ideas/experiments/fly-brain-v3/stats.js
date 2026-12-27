'use strict';
function summary(runs,step=3){
  const table={};
  for(const name of Object.keys(runs[0].results)){
    const row=table[name]={firstTotal:1024*runs.length,bytes:runs[0].results[name].bytes};
    for(const run of runs){
      const c=run.results[name].checks[step];
      for(const field of Object.keys(c))row[field]=(row[field]||0)+c[field];
    }
  }
  return table;
}
function paired(runs,name,control,step=3){
  return runs.map(run=>{
    const a=run.results[name].checks[step],b=run.results[control].checks[step];
    return {first:a.first-b.first,correct:a.correct-b.correct};
  });
}
if(typeof module!=='undefined'){
  module.exports={summary,paired};
  if(require.main===module){
    const {runs}=require('./results.json');
    for(const step of [0,1,2,3]){
      console.log(runs[0].results.base.checks[step].n,'all first last edits stale lost/initial false refused rejected clips');
      for(const [name,r] of Object.entries(summary(runs,step))){
        const pct=(c,n=r.n)=>(100*c/n).toFixed(2);
        console.log(name,pct(r.correct),pct(r.first,r.firstTotal),pct(r.last,r.firstTotal),pct(r.changed,r.n/4),
          r.stale,r.lost+'/'+r.initial,r.falseAnswers,r.refused,r.rejected,r.clips);
      }
    }
    for(const [a,b] of [['split','base'],['splitThin','thin'],['four','byte'],['four','base'],['four','shuffle']])
      console.log(a,b,paired(runs,a,b));
    console.log(runs.map(r=>[r.seed,r.fullDataBytes,...r.tableSizes]));
  }
}

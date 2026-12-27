'use strict';
function pooled(runs,mode,condition,delay){
  const sums={};
  for(const run of runs){
    const row=run.models[mode].cases[condition][delay];
    for(const [key,value] of Object.entries(row))if(typeof value==='number')sums[key]=(sums[key]||0)+value;
  }
  return sums;
}
function paired(runs,control,condition='weak',delay=12){
  return runs.map(({models})=>models.full.cases[condition][delay].correct-models[control].cases[condition][delay].correct);
}
if(typeof module!=='undefined'){
  module.exports={pooled,paired};
  if(require.main===module){
    const {runs}=require('./results.json'),{delays,strengths}=require('./episodes');
    for(const condition of Object.keys(strengths)){
      console.log(condition,'accuracy and counts by delay; at 12 steps: refusals, lastWrong/different, cells, activity');
      for(const mode of Object.keys(runs[0].models)){
        const rows=delays.map(d=>pooled(runs,mode,condition,d));
        const s=rows[3];
        console.log(mode,rows.map(r=>(100*r.correct/r.n).toFixed(2)).join(' '),
          rows.map(r=>r.correct).join(','),s.refused,s.lastWrong+'/'+s.different,(s.cells/s.n).toFixed(1),(s.activity/s.n).toFixed(2));
      }
    }
    for(const mode of Object.keys(runs[0].models))console.log('full minus',mode,paired(runs,mode));
    console.log('shuffle',runs.map(r=>r.common));
  }
}

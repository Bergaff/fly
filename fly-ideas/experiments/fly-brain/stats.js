'use strict';
function summary(runs,drift){
  const subset=runs.filter(r=>r.drift===drift),table={};
  for(const name of Object.keys(subset[0].models)){
    const row=table[name]={pairs:[],writes:0,accepted:0};
    for(const run of subset){
      const m=run.models[name];
      row.pairs.push(m.groups.late.correct);
      row.writes+=m.writes;
      row.accepted+=m.accepted;
      for(const [group,counts] of Object.entries(m.groups)){
        const t=row[group]??={};
        for(const [k,v] of Object.entries(counts))t[k]=(t[k]||0)+v;
      }
    }
  }
  return table;
}
if(typeof module!=='undefined'){
  module.exports={summary};
  if(require.main===module){
    const {runs}=require('./results.json');
    for(const drift of [true,false]){
      const table=summary(runs,drift);
      console.log(drift?'drift':'stable','all, late, changed, stable, old count, newAsk, windows, writes, pairs');
      for(const [m,r] of Object.entries(table)){
        const pct=k=>(100*r[k].correct/r[k].total).toFixed(2);
        console.log(m,...['all','late','changed','stable'].map(pct),r.changed.stale,pct('newAsk'),
          ...[0,1,2,3].map(i=>pct('window'+i)),r.writes,r.pairs);
      }
    }
    const p={};
    for(const run of runs.filter(x=>x.drift))for(const [k,v] of Object.entries(run.parsing)){
      const row=p[k]??={correct:0,total:0};row.correct+=v.correct;row.total+=v.total;
    }
    console.log(p);
  }
}

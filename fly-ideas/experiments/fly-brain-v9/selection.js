'use strict';
const {pooled}=require('./stats'),{external}=require('./task'),{usesGraph,modes}=require('./engine');
function rank(runs,reports){
  return Object.keys(modes).map(m=>{
    const totals=external.map(c=>pooled(runs,c,m));
    const sum=k=>totals.reduce((a,b)=>a+b[k],0);
    const {load}=reports[m];
    const ms=load[3].ms,bytes=load[3].total;
    return {m,bio:usesGraph(m),perfect:sum('perfect'),n:sum('n'),ghost:sum('ghost'),ms,bytes,
      eligible:ms<=20&&bytes<=1048576&&load[48].total<=4194304};
  }).sort((a,b)=>b.perfect-a.perfect||a.ghost-b.ghost||a.ms-b.ms||a.bytes-b.bytes);
}
if(require.main===module){
  const ranks=rank(require('./results.json').runs,require('./performance.json').reports);
  for(const r of ranks)console.log(r.m,r.perfect,r.ghost,r.ms.toFixed(4),r.bytes,r.eligible);
  for(const b of [true,false])console.log('selected',ranks.find(r=>r.bio===b&&r.eligible)?.m);
}
module.exports={rank};

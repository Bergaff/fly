'use strict';
const assert=require('node:assert/strict');
const {scenarios,conditions}=require('./task');
const {runs}=require('./results.json');
const {pooled}=require('./stats');
function audit(c,m){
  const summary=pooled(runs,c,m);
  if(!summary)return;
  const counts={now:0,later:0,refusedLater:0,omitted:0,afterOmitted:0,revived:0};
  for(const r of runs){
    const ps=scenarios(r.seed,c);
    r.cases[c].models[m].codes.forEach((code,i)=>{
      const p=ps[i],removed=code.slice(27);
      const lost=p.streams[1][p.ends[4]-1]===null;
      const before=removed[4*3+p.target],after=removed[5*3+p.target];
      const named=/[0-7]/.test(after);
      counts.now+=+(/[0-7]/.test(before));
      counts.later+=+named;
      counts.refusedLater+=+(after==='-');
      counts.omitted+=+lost;
      counts.afterOmitted+=+(lost&&named);
      counts.revived+=+(before==='8'&&named);
    });
  }
  assert.equal(counts.later+counts.refusedLater+summary.clearLater,summary.n);
  assert.equal(counts.revived,summary.revived);
  return counts;
}
if(require.main===module){
  console.log('condition method | name now, name later, refusal later, cancel lost, name after lost cancel, revived | all blank errors: names / blank queries');
  for(const c of conditions)for(const m of Object.keys(runs[0].cases[c].models)){
    const row=pooled(runs,c,m);
    console.log(c,m,...Object.values(audit(c,m)),'|',row.ghost,row.nullN);
  }
}
module.exports={audit};

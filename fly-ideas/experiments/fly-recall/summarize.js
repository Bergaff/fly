'use strict';
const {methods}=require('./recall');
const conditions=['clean','typo','cut','missing','damaged'];
const metrics=['n','correct','refused','wrong','edited','editedCorrect','stale','unfilteredCorrect',
               'unique','uniqueCorrect'];
function total(runs) {
  const groups={};
  for(const m of methods) {
    const data={};
    for(const k of conditions) {
      const rows=runs.flatMap(r=>k==='damaged'?['typo','cut','missing'].map(t=>r.tests[t][m]):[r.tests[k][m]]);
      data[k]=Object.fromEntries(metrics.map(f=>[f,rows.reduce((s,r)=>s+r[f],0)]));
    }
    data.falsePos=runs.reduce((a,r)=>a+r.falsePos[m],0);
    data.bytes=runs.reduce((a,r)=>a+r.codeBytes[m],0)/runs.length;
    groups[m]=data;
  }
  return groups;
}
if(require.main===module) {
  const d=require('./results.json');
  for(const lang of ['ru','en','all']) {
    const runs=d.runs.filter(r=>lang==='all'||r.lang===lang);
    const groups=total(runs);
    console.log(lang,'clean typo cut missing damaged wrong abstain rank1 false stale edited correct unique[cut / missing] bytes');
    for(const [m,g] of Object.entries(groups)) {
      const pct=(v,n)=>(v*100/n).toFixed(2);
      const s=g.damaged;
      console.log(m,...conditions.map(k=>pct(g[k].correct,g[k].n)),pct(s.wrong,s.n),pct(s.refused,s.n),
        pct(s.unfilteredCorrect,s.n),pct(g.falsePos,d.novel*runs.length),s.stale,pct(s.editedCorrect,s.edited),
        ...['cut','missing'].map(k=>[g[k].unique,pct(g[k].uniqueCorrect,g[k].unique)]),Math.round(g.bytes));
    }
  }
  for(const r of d.runs) {
    const t=total([r]);
    console.log(r.lang,r.seed,t.fly.damaged.correct,t.shuffle.damaged.correct,r.missedEdits,r.duplicates);
  }
}
module.exports={total};

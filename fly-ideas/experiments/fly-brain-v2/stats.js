'use strict';
function pooled(rows){
  const total={correct:0,total:0,answers:0,parsed:0};
  for(const row of rows)for(const k of Object.keys(total))total[k]+=row[k];
  return total;
}
function summarize(runs,layout){
  const rows=runs.filter(r=>r.layout===layout);
  const scores={};
  for(const m of Object.keys(rows[0].scores)){
    scores[m]={};
    for(const g of Object.keys(rows[0].scores[m]))scores[m][g]=pooled(rows.map(r=>r.scores[m][g]));
  }
  return scores;
}
if(typeof module!=='undefined'){
  module.exports={pooled,summarize};
  if(require.main===module){
    const extra=process.argv.includes('--extra');
    const {runs,load}=extra?require('./followup.json'):require('./results.json');
    const fmt=(n,d)=>n+'/'+d+' ('+(100*n/d).toFixed(2)+'%)';
    for(const layout of ['real','shuffle','random','load']){
      const rows=layout==='load'?[load]:runs.filter(r=>r.layout===layout);
      console.log(layout,'known correct, refusals, false near/other');
      for(const [m,{known:k,near:n,other:o}] of Object.entries(summarize(rows,rows[0].layout))){
        console.log(m,fmt(k.correct,k.total),k.total-k.answers,n?fmt(n.answers,n.total):'-',fmt(o.answers,o.total));
      }
      console.log('per stream [false near, false other, lost]',rows.map(r=>[r.scores.score.near?.answers,r.scores.score.other.answers,
        r.scores.raw.known.correct-r.scores.score.known.correct]));
    }
    const rows=runs.filter(r=>r.layout==='real');
    for(const name of Object.keys(rows[0].questions.full)){
      console.log(name,'parsed and correct for old, plain, full. False near/other for full');
      for(const reader of Object.keys(rows[0].questions)){
        const q=rows.map(r=>r.questions[reader][name]),k=pooled(q.map(v=>v.known));
        console.log(reader,k.parsed,fmt(k.correct,k.total),reader==='full'?['near','other'].map(g=>pooled(q.map(v=>v[g])).answers):'');
      }
    }
  }
}

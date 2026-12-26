'use strict';

const kinds=['typo','cut','missing'];
function aggregate(data,lang='all',seed=0) {
  const runs=data.sets.filter(s=>lang==='all'||s.lang===lang)
    .flatMap(s=>s.runs).filter(r=>!seed||r.seed===seed);
  if(!runs.length) throw Error('Empty group');
  const table={};
  for(const name of Object.keys(runs[0].records)) {
    const rows=runs.map(r=>r.records[name]);
    const sum=f=>rows.reduce((a,r)=>a+f(r),0);
    const tests={};
    for(const k of ['clean',...kinds,'all']) {
      const t={};
      for(const field of Object.keys(rows[0].tests.clean)) {
        t[field]=sum(r=>(k==='all'?kinds:[k]).reduce((a,c)=>a+r.tests[c][field],0));
      }
      tests[k]=t;
    }
    const pairs={flyOnly:0,otherOnly:0,both:0,neither:0};
    for(const run of runs) for(const k of kinds) {
      const a=Buffer.from(run.pairs[k].fly,'base64'),b=Buffer.from(run.pairs[k][name],'base64');
      for(let j=0;j<1024;j++) {
        const mask=1<<(j&7),x=a[j>>3]&mask,y=b[j>>3]&mask;
        pairs[x?(y?'both':'flyOnly'):(y?'otherOnly':'neither')]++;
      }
    }
    table[name]={...tests,novel:2048*runs.length,false:sum(r=>r.novelFalse),
      duplicates:sum(r=>r.duplicates),missed:sum(r=>r.missed),pairs};
  }
  return table;
}
if(require.main===module) {
  const d=require(process.argv.includes('--compact')?'./packed85.json':'./results.json');
  const methods=Object.keys(d.sets[0].runs[0].records);
  const pct=(n,total)=>(n*100/total).toFixed(2);
  for(const lang of ['all','ru','en']) {
    const table=aggregate(d,lang);
    console.log(lang,'clean typo cut missing all wrong refuse raw new missed duplicates');
    for(const name of methods) {
      const r=table[name],s=r.all;
      console.log(name,...['clean',...kinds,'all'].map(k=>pct(r[k].correct,r[k].n)),
        ...['wrong','refused','unfiltered'].map(k=>pct(s[k],s.n)),
        pct(r.false,r.novel),r.missed,r.duplicates);
      if(lang==='all')console.log(r.all,r.pairs,r.false);
    }
  }
  for(const s of d.sets) for(const r of s.runs) console.log(s.lang,r.seed,
    ...methods.map(m=>r.records[m].novelFalse),...methods.map(m=>r.records[m].threshold));
}
module.exports={aggregate,kinds};

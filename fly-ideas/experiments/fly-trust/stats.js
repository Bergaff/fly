'use strict';
function pooled(runs,scenario,layout,method,round=5){
  const sums={};
  for(const run of runs){
    const row=run.streams[scenario][layout][method][round-1];
    for(const [k,v] of Object.entries(row))sums[k]=(sums[k]||0)+v;
  }
  return {...sums,n:1024*runs.length};
}
function paired(runs,scenario,layout,a,b){
  return runs.map(run=>{
    const row=run.streams[scenario][layout];
    return row[a][4].correct-row[b][4].correct;
  });
}
if(typeof module!=='undefined'){
  module.exports={pooled,paired};
  if(require.main===module){
    const {runs}=require('./results.json');
    for(const layout of ['real','shuffle']){
      for(const scenario of Object.keys(runs[0].streams)){
        console.log(layout,scenario,'rounds %, stable %, changed %, lost / initial, stale, quiet %, updates, dictionary %');
        for(const method of require('./policy').trustMethods){
          const rows=[1,2,3,4,5].map(r=>pooled(runs,scenario,layout,method,r));
          const s=rows[4],pct=v=>(100*v/s.n).toFixed(2);
          console.log(method,rows.map(r=>pct(r.correct)).join(' '),pct(2*s.stable),pct(2*s.changed),
            s.lost+'/'+s.initialGood,s.stale,pct(s.quiet),s.writes,pct(s.dict));
        }
      }
      console.log('weighted - majority',paired(runs,'independent',layout,'weighted','majority'));
      console.log('origin - weighted',paired(runs,'copies',layout,'origin','weighted'));
    }
  }
}

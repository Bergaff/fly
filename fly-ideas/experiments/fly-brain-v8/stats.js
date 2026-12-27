'use strict';
function pooled(runs,d,m){
  const r={checkpoints:Array(9).fill(0),byTarget:[0,0,0]};
  for(const run of runs){
    const row=run.cases[d].models[m];
    for(const [k,v] of Object.entries(row))if(typeof v==='number')r[k]=(r[k]||0)+v;
    for(const key of ['checkpoints','byTarget'])row[key].forEach((v,i)=>r[key][i]+=v);
  }
  return r;
}
if(typeof module!=='undefined'){
  module.exports={pooled};
  if(require.main===module){
    const {runs}=require('./results.json'),{modes}=require('./memory');
    const {pairs,delays}=require('./task');
    for(const d of delays){
      for(const m of modes){
        const r=pooled(runs,d,m);
        const counts=runs.map(run=>run.cases[d].models[m].perfect);
        console.log(d,m,counts.join(' '),JSON.stringify(r));
      }
      for(const m of ['full','soft','compact','rounded']){
        const data=runs.flatMap(run=>{
          const ps=pairs(run.seed,d);
          return run.cases[d].models[m].rows.map((row,i)=>({audit:row.audit,c:ps[i].names[2]}));
        });
        console.log(d,m,'nonzero/old name',...[0,1].map(j=>
          data.filter(x=>x.audit[j].mass>0).length+'/'+data.filter(x=>x.audit[j].trace===x.c).length));
      }
    }
  }
}

'use strict';
const assert=require('node:assert/strict');
const {metrics}=require('./analyze'),{schedule,seeds,domains}=require('./task');
function summarize(main,extra){
  assert.equal(extra.inputs,main.inputs);assert.equal(extra.config,main.config);
  assert.equal(extra.runs.length,seeds.test.length*domains.length);
  const rows=extra.runs.map(({domain,seed,row},i)=>{
    const original=main.runs[i];
    assert.equal(domain,original.domain);assert.equal(seed,original.seed);
    if(!row.clipped)for(const k of ['start','changed','main'])assert.deepEqual(row[k],original.rows.vector[k]);
    const v=metrics(schedule('test',domain,seed),row,'vector');
    return {domain,main:v.main,stress:v.stress,clipped:row.clipped};
  });
  const result={clipped:rows.reduce((s,r)=>s+r.clipped,0)};
  for(const key of ['overall',...domains]){
    const all=rows.filter(x=>key==='overall'||x.domain===key);
    result[key]={};
    for(const phase of ['main','stress']){
      const r=result[key][phase]={};
      for(const field of Object.keys(all[0][phase]))r[field]=all.reduce((a,x)=>a+x[phase][field],0)/all.length;
    }
  }
  return result;
}
if(require.main===module)console.log(JSON.stringify(summarize(require('./results.json'),require('./compact.json')),null,2));
module.exports={summarize};

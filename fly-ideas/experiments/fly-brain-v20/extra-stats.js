'use strict';
const assert=require('node:assert/strict');
const {random32}=require('../fly-memory/topology');
const {methods,seeds}=require('./extension'),{hash}=require('./inputs');
const periods=['writers','middle','late'],checks=['before','after1','after4','after16','after32'];
const avg=x=>x.reduce((a,b)=>a+b,0)/x.length;
const combine=xs=>Object.fromEntries(Object.keys(xs[0]).map(k=>[k,avg(xs.map(r=>r[k]))]));
function summarize(result){
  assert.equal(result.inputs,hash(require('./reserve-inputs.json')));
  assert.deepEqual(result.runs.map(r=>r.seed),seeds);
  const runs=result.runs.map(({tasks})=>{
    const row={};
    for(const m of methods){
      const o=row[m]={};
      for(const t of periods){
        const d=tasks[t==='writers'?'digits':'gas'][m].out[t];
        const e=o[t]={};
        for(const c of checks){
          const {changed,keep,stale,ny,nn}=d[c];
          assert.equal(ny,t==='writers'?120:384);
          assert.equal(nn,t==='writers'?240:384);
          assert(keep<=nn&&changed+stale<=ny);
          e[c+'Changed']=100*changed/ny;e[c+'Keep']=100*keep/nn;
          e[c+'Stale']=100*stale/ny;
          e[c]=(e[c+'Changed']+e[c+'Keep'])/2;
        }
        e.drop=e.beforeKeep-e.after32Keep;
      }
      o.gas=combine([o.middle,o.late]);o.overall=combine([o.writers,o.gas]);
    }
    return row;
  });
  const n=seeds.length,r=random32(518142);
  const ids=Uint8Array.from({length:10000*n},()=>Math.floor(n*r()));
  const means={},diff={};
  for(const m of methods){
    means[m]=Object.fromEntries([...periods,'gas','overall'].map(t=>[t,combine(runs.map(x=>x[m][t]))]));
    if(m==='real64')continue;
    const deltas=t=>runs.map(x=>x.real64[t].after32-x[m][t].after32);
    const all=deltas('overall'),digits=avg(deltas('writers')),gas=avg(deltas('gas'));
    const boot=new Float64Array(10000);
    for(let i=0;i<boot.length;i++){
      let total=0;for(let j=0;j<n;j++)total+=all[ids[i*n+j]];
      boot[i]=total/n;
    }
    boot.sort();
    diff[m]={mean:avg(all),lo:boot[249],hi:boot[9749],digits,gas,wins:all.filter(d=>d>0).length,
      pass:avg(all)>=2&&boot[249]>0&&digits>0&&gas>0};
  }
  return {means,diff,selection:diff.dense.pass,specific:diff.swap64.pass&&diff.free64.pass};
}
if(require.main===module)console.log(JSON.stringify(summarize(require('./extra.json'))));
module.exports={summarize};

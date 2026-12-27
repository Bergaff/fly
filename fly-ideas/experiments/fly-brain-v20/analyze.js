'use strict';
const assert=require('node:assert/strict');
const {random32}=require('../fly-memory/topology');
const {methods,seeds}=require('./study'),{hash}=require('./inputs');
const periods=['writers','middle','late'];
const endpoints=['mix1','mix16','last','before32','after32'];
const avg=x=>x.reduce((a,b)=>a+b,0)/x.length;
const sum=xs=>xs.reduce((a,b)=>a+b,0);
function perPeriod(run,m,t){
  const digits=t==='writers',C=digits?10:6,N=128*C;
  const mode=run.tasks[digits?'digits':'gas'][m],o=mode.out[t];
  const metrics={};
  for(const [k,v] of Object.entries(o)){
    const half=/^(old0|old|new|lost|changed0|unchanged0)$|Changed$|Keep$|Stale$|Lost$/.test(k);
    metrics[k]=100*v/(half?N/2:N);
  }
  metrics.score=avg(endpoints.map(k=>metrics[k]));
  metrics.drop=metrics.old0-metrics.old;
  metrics.keepDrop=metrics.unchanged0-metrics.after32Keep;
  metrics.earnedBefore=100*sum(mode.rewards.before)/(C*32);
  metrics.earnedAfter=100*sum(mode.rewards.after)/(C*16);
  metrics.firstFour=100*sum(mode.rewards.after.slice(0,4))/(C*2);
  metrics.lastFour=100*sum(mode.rewards.after.slice(-4))/(C*2);
  return metrics;
}
function combine(rows,weights){
  return Object.fromEntries(Object.keys(rows[0]).map(k=>[k,weights?sum(rows.map((x,i)=>x[k]*weights[i])):avg(rows.map(x=>x[k]))]));
}
function aggregate(run,m){
  const [writers,middle,late]=periods.map(t=>perPeriod(run,m,t));
  const gas=combine([middle,late]),overall=combine([writers,gas]);
  return {writers,middle,late,gas,overall};
}
function resampler(){
  const r=random32(5027981),n=seeds.length;
  const ids=Uint8Array.from({length:10000*n},()=>Math.floor(r()*n));
  return values=>{
    assert.equal(values.length,n);
    const means=new Float64Array(10000);
    for(let i=0;i<means.length;i++){
      let total=0;
      for(let j=0;j<n;j++)total+=values[ids[i*n+j]];
      means[i]=total/n;
    }
    means.sort();
    return {mean:avg(values),lo:means[249],hi:means[9749],wins:values.filter(x=>x>1e-10).length,
      losses:values.filter(x=>x< -1e-10).length};
  };
}
function analyze(scores){
  const frozen=require('./manifest.json');
  assert.equal(scores.inputs,hash(frozen));assert.deepEqual(scores.runs.map(r=>r.seed),seeds);
  const runs=scores.runs.map(run=>Object.fromEntries(methods.map(m=>[m,aggregate(run,m)])));
  const boot=resampler(),summary={},differences={},learning={};
  for(const m of methods){
    summary[m]={};learning[m]={};
    for(const t of ['overall','writers','gas','middle','late']){
      summary[m][t]=combine(runs.map(r=>r[m][t]));
    }
    for(const type of ['digits','gas']){
      const C=type==='digits'?10:6;
      const all=scores.runs.map(r=>r.tasks[type][m]);
      const lost=sum(all.map(x=>sum(Object.values(x.out).map(r=>r.lost))));
      const right=sum(all.map(x=>sum(Object.values(x.out).map(r=>r.old0))));
      const forgot=sum(all.map(x=>sum(Object.values(x.out).map(r=>r.after32Lost))));
      const kept=sum(all.map(x=>sum(Object.values(x.out).map(r=>r.unchanged0))));
      learning[m][type]={
        lostPct:100*lost/right,forgotPct:100*forgot/kept,
        before:Array.from({length:32},(_,i)=>100*avg(all.map(r=>r.rewards.before[i]))/C),
        after:Array.from({length:32},(_,i)=>200*avg(all.map(r=>r.rewards.after[i]))/C),
        maxBandit:Math.max(...all.map(x=>x.peaks.bandit)),maxMixed:Math.max(...all.map(x=>x.peaks.mixed))};
    }
  }
  function comparison(a,b,k='score'){
    const deltas=t=>runs.map(r=>r[a][t][k]-r[b][t][k]);
    const all=boot(deltas('overall')),digits=avg(deltas('writers')),gas=avg(deltas('gas'));
    return {...all,digits,gas,pass:all.mean>=2&&all.lo>0&&digits>0&&gas>0};
  }
  for(const m of methods)if(m!=='real64')differences[m]=comparison('real64',m);
  const specific=['swap64','random64'].every(m=>differences[m].pass);
  const practical=specific&&['raw','lift','proto','nearest'].every(m=>differences[m].pass);
  const sensitivity={};
  for(const suffix of ['16','64','256','Proto']){
    const a='real'+suffix,b='swap'+suffix;
    sensitivity[suffix]=Object.fromEntries(['score',...endpoints,'drop','after32Changed','after32Keep'].map(k=>[k,comparison(a,b,k)]));
  }
  const main=runs.map((r,i)=>({seed:seeds[i],...Object.fromEntries(methods.map(m=>[m,r[m].overall.score]))}));
  const overlap=Object.fromEntries(['swap','random'].map(m=>[m,avg(frozen.runs.map(r=>100*r.graphs[m].common/20280))]));
  return {specific,practical,differences,summary,sensitivity,learning,main,overlap};
}
if(require.main===module)console.log(JSON.stringify(analyze(require('./scores.json'))));
module.exports={analyze,perPeriod,aggregate,periods,endpoints,resampler};

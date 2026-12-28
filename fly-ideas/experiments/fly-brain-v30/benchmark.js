'use strict';
const api=require('./memory'),{seeds,schedule,domains,corpus}=require('./task'),{selected}=require('./selection.json');
const {performance}=require('node:perf_hooks'),assert=require('node:assert/strict');
const results=require('./results.json');
const now=()=>performance.now(),med=a=>a.slice().sort((x,y)=>x-y)[a.length>>1];
function bench(domain,m){
  const seed=seeds.test[0],db=corpus('test',domain),s=schedule('test',domain,seed),cfg=selected[m];
  const base=results.runs.find(x=>x.domain===domain&&x.seed===seed).rows[m];
  const keys=['exact','typo','alt','unknown'],sets=[db.keys,s.typo,db.alt,db.unknown];
  const sample=keys.flatMap((k,j)=>Array.from({length:8},(_,i)=>{
    const t=i*[40,40,32,8][j];return [sets[j][t],base.main.codes[k][t]];
  }));
  function block(){
    let t=now();
    const net=api.create(m,seed,cfg);
    const setup=now()-t;
    t=now();
    for(const i of [...s.first,...s.next])net.write(db.keys[i],s.labels[i]);
    const initial=now()-t;
    t=now();
    for(const i of s.update)net.write(db.keys[i],s.revised[i]);
    const update=now()-t;
    for(const i of s.last)net.write(db.keys[i],s.labels[i]);
    assert.deepEqual(net.info(),base.base);
    t=now();
    const answers=sample.map(([key])=>api.decision(net.read(key),cfg));
    const read=now()-t;
    answers.forEach((v,i)=>assert.equal(v<0?'-':v.toString(16),sample[i][1]));
    return {setup,writeUs:initial*1000/240,updateUs:update*1000/80,queryUs:read*1000/sample.length};
  }
  block();
  const blocks=Array.from({length:5},block);
  return {...Object.fromEntries(Object.keys(blocks[0]).map(k=>[k,med(blocks.map(r=>r[k]))])),blocks};
}
const reports={};
for(const t of domains){
  reports[t]={};
  for(const m of api.methods){reports[t][m]=bench(t,m);console.error(t,m,'OK');}
}
console.log(JSON.stringify({version:process.version,platform:process.platform,reports,maxRssKiB:process.resourceUsage().maxRSS}));

'use strict';
const api=require('./study'),{data}=require('./inputs');
const {performance}=require('node:perf_hooks');
const now=()=>performance.now();
const median=a=>a.slice().sort((x,y)=>x-y)[a.length>>1];
const seed=api.seeds[0];
function bench(d,m){
  const setup=[];let enc;
  for(let i=0;i<3;i++){const t=now();enc=api.encoder(m,d.n,seed);setup.push(now()-t);}
  const ids=api.schedule(d,seed).mixed.flat(),N=ids.length;
  const test=Object.values(d.tests)[0],examples=Array.from({length:N},(_,i)=>test[(i% d.C)*128+Math.floor(i/d.C)]);
  function block(){
    const net=api.learner(m,d.n,d.C);let sum=0;
    const t0=now();
    for(const id of ids)net.teach(enc.encode(d.raw[id]),d.labels[id]);
    const t1=now();
    for(const id of examples)sum+=net.predict(enc.encode(d.raw[id]),.5);
    const t2=now();
    return {teach:(t1-t0)*1000/N,read:(t2-t1)*1000/N,sum,stored:net.bytes()};
  }
  const warm=block(),blocks=Array.from({length:7},block);
  if(blocks.some(x=>x.sum!==warm.sum||x.stored!==warm.stored))throw Error('Timing mismatch');
  const calibration=2*d.n*8;
  return {N,setup,setupMs:median(setup),blocks,teachUs:median(blocks.map(x=>x.teach)),readUs:median(blocks.map(x=>x.read)),
    calibration,encoder:enc.bytes,state:warm.stored,bytes:calibration+enc.bytes+warm.stored};
}
function run(){
  const reports={};
  for(const [t,d] of Object.entries(data)){
    reports[t]={};
    for(const m of api.methods)reports[t][m]=bench(d,m);
  }
  return {seed,node:process.version,platform:process.platform,arch:process.arch,reports,maxRssKiB:process.resourceUsage().maxRSS};
}
if(require.main===module)console.log(JSON.stringify(run()));

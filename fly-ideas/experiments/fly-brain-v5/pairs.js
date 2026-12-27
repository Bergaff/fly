'use strict';
const {random32}=require('../fly-memory/topology');
const {Memory,codes,compile,rewire}=require('./network');
const {generate,trainOne}=require('./episodes');
const {names,reciprocal}=require('./followup');
const {digest,weightHash}=require('./run');
const graph=require('./recurrent.json');
const seeds=[5501,5519,5531,5557,5573,5591];
const variants=['full','shuffle','preserve','singlesMoved','pairsMoved'];
function preserve(seed,variant){
  const rand=random32(seed+87200+variants.indexOf(variant)*1000);
  const rows=graph.targets.map(r=>new Set(r));
  const pairs=[[],[]],single=[[],[],[],[]];
  const side=i=>Number(i>=graph.split);
  rows.forEach((row,i)=>row.forEach(j=>{
    if(!rows[j].has(i))single[2*side(i)+side(j)].push([i,j]);
    else if(i<j&&side(i)===side(j))pairs[side(i)].push([i,j]);
  }));
  function swap(edges,both){
    const select=()=>edges[Math.floor(rand()*edges.length)];
    let count=0;
    for(let t=0;t<20*edges.length;t++){
      const a=select(),b=select();
      if(both&&rand()<.5)a.reverse();
      if(both&&rand()<.5)b.reverse();
      const [i,j]=a,[u,v]=b;
      if(i===v||u===j||i===u||j===v||rows[i].has(v)||rows[v].has(i)||rows[u].has(j)||rows[j].has(u))continue;
      rows[i].delete(j);rows[u].delete(v);rows[i].add(v);rows[u].add(j);
      if(both){
        rows[j].delete(i);rows[v].delete(u);rows[v].add(i);rows[j].add(u);
      }
      a[1]=v;b[1]=j;count++;
    }
    return count;
  }
  let mutualSwaps=0,singleSwaps=0;
  if(variant!=='singlesMoved')for(const edges of pairs)mutualSwaps+=swap(edges,true);
  if(variant!=='pairsMoved')for(const edges of single)singleSwaps+=swap(edges,false);
  const targets=rows.map(r=>[...r].sort((a,b)=>a-b));
  return {targets,mutualSwaps,singleSwaps};
}
function trial(seed){
  const data=generate(seed),inputs=codes(seed,names),models={};
  for(const mode of variants){
    const {targets,mutualSwaps,singleSwaps}=mode==='full'?graph:mode==='shuffle'?rewire(seed):preserve(seed,mode);
    const net=new Memory('full',{inputs,real:compile(targets)});
    const common=targets.reduce((a,row,i)=>a+row.filter(j=>graph.targets[i].includes(j)).length,0);
    for(const row of data.train)trainOne(net,row,data.key);
    const weights=weightHash(net),cases={};
    for(const level of [.2,.3]){
      const group=cases[level]={};
      for(const d of [12,24])group[d]={n:0,correct:0,refused:0,answers:[]};
      for(const {cue,noise} of data.test){
        net.cue(cue);
        for(let d=1;d<=24;d++){
          net.step(noise[d-1],level);
          if(!group[d])continue;
          const id=net.read().id,row=group[d];
          row.answers.push(id);row.n++;row.correct+=+(id===data.key[cue]);row.refused+=+(id<0);
        }
      }
    }
    if(weightHash(net)!==weights)throw Error('Weights changed during test');
    models[mode]={common,reciprocal:reciprocal(targets),mutualSwaps,singleSwaps,weights,cases};
  }
  console.error(seed,'done');
  return {seed,hash:digest(JSON.stringify(data)),models};
}
if(require.main===module){
  const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
  if(!isMainThread)parentPort.postMessage(trial(workerData));
  else{
    const launch=seed=>new Promise((resolve,reject)=>{
      const w=new Worker(__filename,{workerData:seed});
      w.once('message',resolve);w.once('error',reject);
    });
    (async()=>{
      const runs=[];
      for(let i=0;i<seeds.length;i+=2)runs.push(...await Promise.all(seeds.slice(i,i+2).map(launch)));
      console.log(JSON.stringify({node:process.version,names,runs}));
    })().catch(err=>{console.error(err);process.exitCode=1;});
  }
}
module.exports={seeds,variants,preserve,trial};

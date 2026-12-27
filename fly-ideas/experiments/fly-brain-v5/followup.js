'use strict';
const {Memory,codes,compile,rewire}=require('./network');
const {random32}=require('../fly-memory/topology');
const {generate,trainOne}=require('./episodes');
const {digest,weightHash}=require('./run');
const graph=require('./recurrent.json');
const names=['Лариса','Надежда','Галина','Татьяна','Валерия','Софья','Светлана','Марина'];
const seeds=[5303,5323,5347,5381,5407,5431],strengths=[.1,.2,.3,.4,.5,1];
function permute(seed){
  const rand=random32(seed+58100);
  const p=graph.targets.map((_,i)=>i);
  for(const [a,b] of [[0,graph.split],[graph.split,p.length]]){
    for(let i=b-1;i>a;i--){
      const j=a+Math.floor(rand()*(i-a+1));
      [p[i],p[j]]=[p[j],p[i]];
    }
  }
  const targets=[];
  graph.targets.forEach((row,i)=>targets[p[i]]=row.map(j=>p[j]).sort((a,b)=>a-b));
  return {targets,p};
}
function reciprocal(rows){
  return rows.reduce((acc,row,i)=>acc+row.filter(j=>rows[j].includes(i)).length,0);
}
function measure(net,data){
  const learning=Array(8).fill(0);
  data.train.forEach((row,i)=>{learning[i>>7]+=+trainOne(net,row,data.key);});
  const weights=weightHash(net),cases={};
  for(const level of strengths){
    const group=cases[level]={};
    for(const d of [12,24])group[d]={n:0,correct:0,refused:0,answers:[]};
    for(const {cue,noise} of data.test){
      net.cue(cue);
      for(let d=1;d<=24;d++){
        net.step(noise[d-1],level);
        if(!group[d])continue;
        const id=net.read().id,row=group[d];
        row.n++;row.correct+=+(id===data.key[cue]);row.refused+=+(id<0);
        row.answers.push(id);
      }
    }
  }
  if(weights!==weightHash(net))throw Error('Weights changed during test');
  return {learning,weights,cases};
}
function trial(seed){
  const data=generate(seed),mix=rewire(seed),relabeled=permute(seed);
  const inputs=codes(seed,names),real=compile(graph.targets),shuffle=compile(mix.targets);
  const env={real,shuffle,inputs};
  const models={
    full:new Memory('full',env),
    shuffle:new Memory('shuffle',env),
    relabeled:new Memory('full',{inputs,real:compile(relabeled.targets)}),
    noDecay:new Memory('noDecay',env),
    shuffledNoDecay:new Memory('noDecay',{inputs,real:shuffle}),
    sum:new Memory('passive',env)
  };
  models.sum.keep=1;
  const results=Object.fromEntries(Object.entries(models).map(([m,net])=>[m,measure(net,data)]));
  console.error('done',seed);
  return {seed,hash:digest(JSON.stringify(data)),reciprocal:[graph.targets,mix.targets,relabeled.targets].map(reciprocal),models:results};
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
      console.log(JSON.stringify({node:process.version,names,strengths,runs}));
    })().catch(err=>{console.error(err);process.exitCode=1;});
  }
}
module.exports={names,permute,reciprocal,trial};

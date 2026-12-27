'use strict';
const {createHash}=require('node:crypto');
const {Memory,modes,setup}=require('./network');
const {seeds,delays,strengths,generate,trainOne}=require('./episodes');
const digest=x=>createHash('sha256').update(x).digest('hex');
const weightHash=m=>digest(Buffer.from(m.weights.buffer));
function testMode(memory,{key,test}){
  const cases={};
  for(const [condition,strength] of Object.entries(strengths)){
    const group=cases[condition]={};
    for(const d of delays)group[d]={n:0,correct:0,refused:0,lastWrong:0,different:0,
      cells:0,activity:0,margin:0,answers:[]};
    for(const {cue,noise} of test){
      memory.cue(cue);
      for(let d=0;d<=24;d++){
        if(d>0)memory.step(noise[d-1],strength);
        const row=group[d];
        if(!row)continue;
        const {id,margin}=memory.read();
        row.answers.push(id);
        row.n++;row.correct+=+(id===key[cue]);row.refused+=+(id<0);
        if(d>0&&strength>0&&noise[d-1]!==cue){
          row.different++;row.lastWrong+=+(id===key[noise[d-1]]);
        }
        row.cells+=memory.size;row.activity+=memory.activity();row.margin+=margin;
      }
    }
  }
  return cases;
}
function trial(seed){
  const data=generate(seed),env=setup(seed),models={};
  for(const mode of modes){
    const net=new Memory(mode,env);
    const learning=Array(8).fill(0);
    data.train.forEach((row,i)=>{learning[i>>7]+=+trainOne(net,row,data.key);});
    const weights=weightHash(net);
    const cases=testMode(net,data);
    if(weights!==weightHash(net))throw Error('Weights changed during test');
    models[mode]={learning,weights,cases};
  }
  console.error('done',seed);
  return {seed,hash:digest(JSON.stringify(data)),common:env.common,swaps:env.swaps,models};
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
      console.log(JSON.stringify({node:process.version,runs}));
    })().catch(err=>{console.error(err);process.exitCode=1;});
  }
}
module.exports={digest,weightHash,testMode,trial};

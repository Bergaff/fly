'use strict';
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {stream,seeds,checkpoints}=require('./stream');
const {create,variants,extra,scatter,input}=require('./banks');
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
// The evaluator memoizes deterministic features for the repeated exact queries.
// No model can look up training keys, targets or any other item's features.
function features(models,key,seed){
  const x=input(key,seed),g=models.base.graph;
  const base=g.best(x);
  if(models.scatter)return {base,four:base,scatter:scatter(key,base),randomFour:models.randomFour.code(key)};
  const split=g.best(x,models.split.bank(key));
  return {base,split,thin:base.subarray(0,16),splitThin:split.subarray(0,16),
    byte:base,four:base,shuffle:models.shuffle.graph.best(x),random:models.random.code(key)};
}
function evaluate(model,name,s,codes,n,wasCorrect){
  const counts={n,correct:0,changed:0,stale:0,first:0,last:0,refused:0,initial:0,lost:0,
    falseAnswers:0,unknown:s.unknown.length};
  for(let i=0;i<n;i++){
    const answer=model.read(s.keys[i],codes[i][name]),ok=answer===s.truth[i];
    counts.correct+=+ok;
    counts.refused+=+(answer===-1);
    if(s.old[i]!==s.truth[i]){
      counts.changed+=+ok;
      counts.stale+=+(answer===s.old[i]);
    }
    if(i<1024){
      if(n===1024)wasCorrect[i]=ok;
      counts.first+=+ok;
      counts.initial+=+wasCorrect[i];
      counts.lost+=+(wasCorrect[i]&&!ok);
    }
    if(i>=n-1024)counts.last+=+ok;
  }
  for(const key of s.unknown)counts.falseAnswers+=+(model.read(key)!==-1);
  return counts;
}
function trial(seed,follow=false){
  const s=stream(seed),names=Object.keys(follow?extra:variants),models={},correct={},codes=[],results={};
  for(const name of names){
    models[name]=create(name,seed);
    correct[name]=[];
    results[name]={bytes:models[name].bytes,rejected:0,checks:[]};
  }
  function write(i,edit){
    for(const name of names){
      if(!models[name].write(s.keys[i],edit?s.truth[i]:s.old[i],edit,codes[i][name]))
        results[name].rejected++;
    }
  }
  for(const {start,edits} of s.blocks){
    const n=start+1024;
    for(let i=start;i<n;i++){
      codes.push(features(models,s.keys[i],seed));
      write(i,false);
    }
    for(const i of edits)write(i,true);
    if(!checkpoints.includes(n))continue;
    for(const name of names){
      const row=evaluate(models[name],name,s,codes,n,correct[name]);
      row.rejected=results[name].rejected;
      row.clips=models[name].clips??0;
      results[name].checks.push(row);
    }
    console.error(seed,n,'done');
  }
  return {seed,hash:digest(s),results,fullDataBytes:(models.full||models.compact).end,
    tableSizes:follow?[models.compact.size]:[models.full.size,models.finger.size]};
}
if(require.main===module){
  const {Worker,isMainThread,workerData,parentPort}=require('node:worker_threads');
  if(!isMainThread)parentPort.postMessage(trial(workerData.seed,workerData.follow));
  else{
    const follow=process.argv.includes('--extra'),ids=follow?[3301,3331,3373]:seeds;
    const launch=seed=>new Promise((resolve,reject)=>{
      const w=new Worker(__filename,{workerData:{seed,follow}});
      w.once('message',resolve);w.once('error',reject);
    });
    (async()=>{
      const runs=await Promise.all(ids.slice(0,2).map(launch));
      runs.push(await launch(ids[2]));
      const files=['banks.js','stream.js','run.js'];
      console.log(JSON.stringify({node:process.version,source:files.map(f=>digest(fs.readFileSync(f,'utf8'))),runs},null,2));
    })().catch(e=>{console.error(e);process.exitCode=1;});
  }
}
module.exports={trial,digest,features,evaluate};

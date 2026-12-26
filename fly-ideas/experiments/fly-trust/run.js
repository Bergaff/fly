'use strict';
const {random32}=require('../fly-memory/topology');
const {shuffled}=require('../fly-recall/data');
const {sha}=require('../fly-128/sample');
const {reserved}=require('../fly-plasticity/holdout');
const {encode}=require('../fly-plasticity/stream');
const {Corrected}=require('../fly-plasticity/correction');
const {trustMethods,Ballot}=require('./policy');
const scenarios=['independent','copies','falseCopies','drift'];
const rates=[.95,.85,.75,.65,.55];
const range=n=>Array.from({length:n},(_,i)=>i);
function generate(seed,scenario){
  if(!scenarios.includes(scenario))throw Error('Unknown scenario');
  const past=random32(seed+100000),rng=random32(seed+200000);
  const history=rates.map(p=>range(80).filter(()=>past()<p).length);
  const initial=range(2048).map(()=>Math.floor(128*rng()));
  const alternative=initial.slice(0,1024).map(v=>(v+1+Math.floor(127*rng()))%128);
  const truth=initial.map((v,i)=>i>=512&&i<1024?alternative[i]:v);
  const order=shuffled(range(2048),rng);
  const stories=range(1024).map(i=>{
    const ids=shuffled(range(5),rng);
    const wrong=i<512?alternative[i]:initial[i];
    const direct=ids.map(a=>rng()<rates[scenario==='drift'?4-a:a]?truth[i]:wrong);
    return ids.map((author,r)=>{
      const shared=r<3&&(scenario==='copies'||scenario==='falseCopies');
      const value=shared?(scenario==='copies'?direct[0]:wrong):direct[r];
      return {author,origin:shared?ids[0]:author,value};
    });
  });
  const rounds=range(5).map(r=>shuffled(range(1024),rng).map(i=>[i,stories[i][r]]));
  return {initial,order,history,truth,rounds};
}
// Only the evaluator can access the ground truth. Decisions are shared by all layouts.
function decisions({history,rounds},method){
  const ballots=range(1024).map(()=>new Ballot(method,history));
  return rounds.map(events=>events.map(([i,msg])=>[i,ballots[i].report(msg)]));
}
function start({initial,order},codes){
  const net=new Corrected(128,'suppress');
  for(const i of order)net.write(codes[i],initial[i]);
  return {weights:net.weights,baseline:codes.map(c=>net.read(c).id)};
}
function evaluate({initial,truth,rounds},codes,{weights,baseline},actions){
  const net=new Corrected(128,'suppress');
  net.weights.set(weights);
  const dictionary=initial.slice();
  let writes=0,accepted=0;
  const firstFalse=new Set(rounds[0].filter(([i,m])=>i<512&&baseline[i]===truth[i]&&m.value!==truth[i]).map(([i])=>i));
  return actions.map((events,r)=>{
    for(const [i,label] of events){
      if(label===null)continue;
      accepted++;
      dictionary[i]=label;
      if(net.read(codes[i]).id!==label){
        net.write(codes[i],label,true);
        writes++;
      }
    }
    const s={writes,accepted,stable:0,changed:0,stale:0,quiet:0,initialGood:0,lost:0,
      falseN:firstFalse.size,falseLost:0,dict:0,refused:0};
    for(let i=0;i<2048;i++){
      const id=net.read(codes[i]).id,ok=id===truth[i];
      if(i>=1024){s.quiet+=+ok;continue;}
      s.dict+=+(dictionary[i]===truth[i]);
      s.refused+=+(id===-1);
      if(i<512){
        s.stable+=+ok;
        if(baseline[i]===truth[i]){
          s.initialGood++;
          s.lost+=+!ok;
          if(firstFalse.has(i))s.falseLost+=+!ok;
        }
      }else{
        s.changed+=+ok;
        s.stale+=+(id===initial[i]);
      }
    }
    s.correct=s.stable+s.changed;
    return s;
  });
}
function main(file){
  const runs=[];
  for(const lang of ['ru','en']){
    const {keys,hash}=reserved(lang,file);
    if(hash!==require('../fly-plasticity/holdout.json').sets.find(s=>s.lang===lang).hash)
      throw Error('Input changed');
    for(const seed of [2011,2027,2063]){
      const bank=encode(keys,lang,seed);
      const scheduleSeed=seed+(lang==='ru'?0:10000);
      const original=generate(scheduleSeed,'independent');
      const layouts=['real','shuffle'];
      const starts=Object.fromEntries(layouts.map(l=>[l,start(original,bank.exact[l])]));
      const run={lang,hash,seed,scheduleSeed,history:original.history,common:bank.commonEdges,
        collisions:bank.collisions,streams:{}};
      for(const scenario of scenarios){
        const stream=generate(scheduleSeed,scenario);
        const row={hash:sha(JSON.stringify(stream)),real:{},shuffle:{}};
        for(const method of trustMethods){
          const actions=decisions(stream,method);
          for(const l of layouts)row[l][method]=evaluate(stream,bank.exact[l],starts[l],actions);
        }
        run.streams[scenario]=row;
      }
      runs.push(run);
      console.error(lang,seed,'complete');
    }
  }
  return {node:process.version,runs};
}
if(require.main===module)process.stdout.write(JSON.stringify(main(process.argv[2]))+'\n');
module.exports={generate,decisions,scenarios,start,evaluate};

'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const api=require('./study'),{data,hash,controls,inspect,spec,digestFile}=require('./inputs');
const {createHash}=require('node:crypto');
const checkpoints=[1,4,16,32];
function encodeBank(d,seed){
  const mat=api.matrix(d.n,seed);
  const vectors={raw:d.raw,lift:d.raw.map(x=>api.lift(x,mat))};
  for(const type of api.types){
    const g=api.graph(type,seed);
    for(const k of api.widths)vectors[type+k]=[];
    for(const x of vectors.lift){
      const ids=api.project(x,g,256);
      const scores=new Map();
      for(const i of ids){
        let s=0;
        for(let e=g.ptr[i];e<g.ptr[i+1];e++)s+=x[g.edges[e]];
        scores.set(i,s/Math.sqrt(g.ptr[i+1]-g.ptr[i]));
      }
      const ranked=Array.from(ids).sort((a,b)=>scores.get(b)-scores.get(a)||a-b);
      for(const k of api.widths)vectors[type+k].push(Uint16Array.from(ranked.slice(0,k)).sort());
    }
  }
  return vectors;
}
function measure(d,s,m,X,onRead){
  const {C,labels,tests,n}=d;
  const control=controls(d,s),out={},prior={},digest=createHash('sha256');
  let reads=0;
  for(const t in tests)out[t]={};
  const peaks={};
  function examine(net,key,actions=null){
    if(onRead)onRead(net,true);
    for(const [t,ids] of Object.entries(tests)){
      const sample=Uint8Array.from(ids,id=>net.predict(X[id],s.tie[id]));
      digest.update(sample);reads+=ids.length;
      let right=0,old=0,lost=0,changed=0,stale=0,forgot=0;
      const isShift=key.startsWith('after');
      for(const [j,id] of ids.entries()){
        const c=labels[id],a=sample[j],ok=a===(actions?actions[c]:c);
        right+=+ok;
        if(s.old.includes(c)){
          old+=+ok;
          if(key==='last'&&!ok&&prior[t].first[j]===c)lost++;
        }
        if(s.changed.includes(c)){
          changed+=+ok;
          if(isShift)stale+=+(a===s.initial[c]);
        }else if(isShift&&!ok&&prior[t].before[j]===s.initial[c])forgot++;
      }
      if(key==='first')prior[t]={first:sample};
      if(key==='before32')prior[t].before=sample;
      const r=out[t];r[key]=right;
      if(key==='first')r.old0=old;
      if(key==='last')Object.assign(r,{old,new:right-old,lost});
      if(key==='before32')Object.assign(r,{unchanged0:right-changed,changed0:changed});
      if(isShift){
        r[key+'Changed']=changed;r[key+'Keep']=right-changed;
        r[key+'Stale']=stale;r[key+'Lost']=forgot;
      }
    }
    if(onRead)onRead(net,false);
  }
  let net=api.learner(m,n,C);
  for(const [i,round] of s.mixed.entries()){
    for(const id of round)net.teach(X[id],labels[id]);
    if(checkpoints.includes(i+1))examine(net,'mix'+(i+1));
  }
  peaks.mixed=net.bytes();
  net=api.learner(m,n,C);
  for(const id of s.first.flat())net.teach(X[id],labels[id]);
  examine(net,'first');
  for(const id of s.second.flat())net.teach(X[id],labels[id]);
  examine(net,'last');
  const rewards={};
  function play(rounds,actions,phase,blind){
    const counts=[],choices=[];
    for(const [i,round] of rounds.entries()){
      let good=0;
      for(const [j,{id,explore,tie,draw}] of round.entries()){
        const action=explore?Math.floor(3*draw):net.predict(X[id],tie);
        const r=blind?control.signs[i][j]:action===actions[labels[id]]?1:-1;
        net.reward(X[id],action,r);
        choices.push(2*action+Number(r>0));good+=+(r>0);
      }
      counts.push(good);
      if(!blind&&checkpoints.includes(i+1))examine(net,phase+(i+1),actions);
    }
    digest.update(Uint8Array.from(choices));
    if(!blind)rewards[phase]=counts;
  }
  net=api.learner(m,n,3);
  play(s.before,s.initial,'before',false);
  play(s.after,s.switched,'after',false);
  peaks.bandit=net.bytes();
  net=api.learner(m,n,C);
  s.mixed.forEach((round,i)=>round.forEach((id,j)=>net.teach(X[id],control.labels[i][j])));
  examine(net,'blindLabel');
  net=api.learner(m,n,3);
  play(s.before,s.initial,'blind',true);
  examine(net,'blindReward',s.initial);
  return {out,rewards,peaks,reads,digest:digest.digest('hex')};
}
function run(seed){
  const result={seed,tasks:{}};
  for(const [type,d] of Object.entries(data)){
    const s=api.schedule(d,seed),vectors=encodeBank(d,seed),rows={};
    for(const m of api.methods)rows[m]=measure(d,s,m,vectors[api.config(m,d.n).code]);
    result.tasks[type]=rows;
  }
  return result;
}
function execute(folder){
  const frozen=require('./manifest.json');
  for(const [f,digest] of Object.entries(frozen.files))assert.equal(digestFile(f),digest,f);
  Object.values(data).forEach(inspect);
  if(folder)fs.mkdirSync(folder,{recursive:true});
  const runs=[];
  for(const [i,seed] of api.seeds.entries()){
    const settings=spec(seed);assert.deepEqual(settings,frozen.runs[i]);
    const file=folder&&path.join(folder,seed+'.json'),key=hash([frozen.files,settings]);
    let row;
    if(file&&fs.existsSync(file)){
      const saved=JSON.parse(fs.readFileSync(file,'utf8'));
      assert.equal(saved.key,key);assert.equal(saved.sha,hash(saved.row));row=saved.row;
    }else{
      row=run(seed);
      if(file){
        const tmp=file+'.'+process.pid+'.tmp';
        fs.writeFileSync(tmp,JSON.stringify({key,sha:hash(row),row}),{flag:'wx'});
        fs.renameSync(tmp,file);
      }
    }
    assert.equal(row.seed,seed);runs.push(row);
    console.error(i+1,'/',api.seeds.length,seed,'OK');
  }
  return {inputs:hash(frozen),runs};
}
if(require.main===module)console.log(JSON.stringify(execute(process.argv[2])));
module.exports={execute,encodeBank,measure};

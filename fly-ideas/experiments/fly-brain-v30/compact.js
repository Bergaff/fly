'use strict';
const assert=require('node:assert/strict');
const api=require('./memory'),{pack}=require('./run'),{hash,manifest}=require('./inputs');
const {corpus,seeds,schedule,domains}=require('./task');
const selection=require('./selection.json');
function unpack(bytes,i){return ((bytes[i>>1]>>((i&1)*4))&15)-7;}
function encode(key,seed){
  const {v}=api.encode('vector',key,seed);
  const bytes=new Uint8Array(256);let sum=0,clipped=0;
  for(let i=0;i<512;i++){
    const a=Math.max(-7,Math.min(7,v[i]));
    clipped+=+(a!==v[i]);sum+=a*a;
    bytes[i>>1]|=(a+7)<<((i&1)*4);
  }
  return {bytes,len:Math.fround(Math.sqrt(sum)),clipped};
}
function execute(db,s){
  const store=new Map(),cfg=selection.selected.vector;
  let clipped=0,bytes=api.header;
  function put(ids,labels){
    for(const i of ids){
      const key=api.normalize(db.keys[i]),id=api.fingerprint(key);
      if(store.has(id)){store.get(id).label=labels[i];continue;}
      const p=encode(key,s.seed);clipped+=p.clipped;
      bytes+=p.bytes.byteLength+4+13;
      assert(bytes<=api.budget);
      store.set(id,{label:labels[i],bytes:p.bytes,len:p.len});
    }
  }
  function read(input){
    const x=api.encode('vector',api.normalize(input),s.seed);
    const active=[];
    for(let i=0;i<512;i++)if(x.v[i])active.push(i);
    let score=-Infinity,next=-Infinity,answer=-1,found;
    for(const [id,p] of store){
      let dot=0;
      for(let j=0;j<active.length;j++){
        const i=active[j];dot+=x.v[i]*unpack(p.bytes,i);
      }
      const value=dot/(x.len*p.len||1);
      if(value>score){next=score;score=value;found=id;answer=p.label;}
      else if(value>next)next=value;
    }
    return {answer,score,gap:score-Math.max(0,next),found};
  }
  const old=()=>s.first.slice().sort((a,b)=>a-b).map(i=>read(db.keys[i]));
  const phase=()=>({exact:db.keys.slice(0,320).map(read),typo:s.typo.map(read),alt:db.alt.map(read),unknown:db.unknown.map(read)});
  put(s.first,s.labels);const start=old();
  put(s.next,s.labels);put(s.update,s.revised);const changed=old();
  put(s.last,s.labels);const main=phase(),base={bytes,evicted:0,stored:store.size};
  put(s.background,s.labels);const stress=phase(),end={bytes,evicted:0,stored:store.size};
  return {clipped,...pack({start,changed,main,stress,base,end},db,s,'vector',cfg)};
}
function run(){
  const lock=manifest();assert.deepEqual(lock,require('./manifest.json'));
  const runs=domains.flatMap(domain=>seeds.test.map(seed=>{
    const row=execute(corpus('test',domain),schedule('test',domain,seed));
    console.error(domain,seed,'OK');
    return {seed,domain,row};
  }));
  return {inputs:hash(lock),config:hash(selection),runs};
}
if(require.main===module)console.log(JSON.stringify(run()));
module.exports={execute,encode,unpack,run};

'use strict';
const fs=require('node:fs');
const {random32,topology}=require('../fly-memory/topology');
const graph=require('../fly-memory/graph.json');
const {Features,Layer,grams}=require('../fly-recall/recall');
const {russian,english,shuffled,typo}=require('../fly-recall/data');
const {split,sha}=require('../fly-128/sample');
function fresh(lang,file) {
  const {used,d,hash}=split(lang,file);
  if(hash!==require('../fly-128/results.json').sets.find(s=>s.lang===lang).hash)
    throw Error('Previous split did not reproduce');
  for(const key of [...d.keys,...d.unknown,...d.tune,...d.queries.flatMap(q=>[q.typo,q.missing,q.cut])])used.add(key);
  const pool=lang==='ru'?russian():english(fs.readFileSync(file,'utf8'));
  const unseen=pool.filter(x=>!used.has(x));
  const keys=shuffled(unseen,random32(1103)).slice(0,2048);
  if(new Set(keys).size!==2048)throw Error('Too few keys');
  return {keys,available:unseen.length,hash:sha(JSON.stringify(keys))};
}
function schedule(seed,classes) {
  const rng=random32(seed+100*classes);
  const choose=(...skip)=>{
    let v;
    do {v=Math.floor(rng()*classes);}while(skip.includes(v));
    return v;
  };
  const labels=Array.from({length:2048},()=>choose());
  const second=labels.map((v,i)=>i>=512&&i<1024?choose(v):v);
  const third=second.map((v,i)=>i>=512&&i<1024?choose(labels[i],v):v);
  const order=random32(seed+12345);
  const range=(n,start=0)=>Array.from({length:n},(_,i)=>i+start);
  const mix=x=>shuffled(x,order);
  const confirmation=[...range(256,256),...range(256,768)];
  const first=mix(range(1024)),check=[...mix(confirmation),...mix(confirmation)];
  const C=mix(range(256,512)),D=mix(range(256,768)),newKeys=mix(range(1024,1024));
  const rounds=range(4).map(j=>mix([...newKeys.slice(j*256,(j+1)*256),
      ...C.slice(j*64,(j+1)*64),...D.slice(j*64,(j+1)*64)]));
  return {first,check,rounds,again:mix([...C,...D]),labels,second,third};
}
function encode(keys,lang,seed) {
  const input=new Features(seed,274);
  const graph2=topology(graph,seed);
  const layer=new Layer(topology(graph)),mixed=new Layer(graph2);
  const random=random32(seed+800);
  function bank(texts) {
    const x=texts.map(s=>input.encode(grams(s)));
    const real=x.map(v=>layer.encode(v)),shuffle=x.map(v=>mixed.encode(v));
    return {real,shuffle,texts};
  }
  const exact=bank(keys),noisy=bank(keys.map(k=>typo(k,lang,random)));
  const duplicates=arr=>arr.length-new Set(arr.map(x=>x.join(','))).size;
  return {exact,noisy,commonEdges:graph2.common,collisions:[duplicates(exact.real),duplicates(exact.shuffle)]};
}
module.exports={fresh,schedule,encode};

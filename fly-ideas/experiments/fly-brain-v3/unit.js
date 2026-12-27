'use strict';
const assert=require('node:assert/strict');
const {variants,create,route,limit,pack}=require('./banks');
const {stream,seeds}=require('./stream');
const {features}=require('./run');
const {encoder}=require('../fly-brain/brain');
const {Corrected}=require('../fly-plasticity/correction');
for(const seed of seeds){
  const s=stream(seed);
  assert.equal(new Set([...s.keys,...s.unknown]).size,36864);
  for(const b of s.blocks){
    assert.equal(new Set(b.edits).size,256);
    for(const i of b.edits)assert(i>=b.start&&i<b.start+1024&&s.old[i]!==s.truth[i]);
  }
}
const seed=seeds[0],s=stream(seed),stores={};
for(const name of Object.keys(variants)){
  const store=stores[name]=create(name,seed);
  assert(store.bytes<=limit);
  assert.equal(store.read('зонт'),-1);
  assert(store.write('зонт',0));
  assert.equal(store.read('зонт'),0);
  assert(store.write('зонт',63,true));
  assert.equal(store.read('зонт'),63);
  assert.throws(()=>store.write('зонт',64));
  if(!store.cfg)continue;
  const before=store.weights.slice(),bank=store.bank('зонт');
  let key='другой зонт';
  while(route(key)===bank)key+='а';
  store.write(key,42);
  if(name==='split'||name==='splitThin'||name==='four'||name==='shuffle'){
    for(let i=0;i<store.weights.length;i++){
      const b=store.cfg.split?Math.floor(i/64)%4:Math.floor(i/(64*3715));
      if(b===bank)assert.equal(store.weights[i],before[i]);
    }
  }
}
const reference=encoder('real',seed),control=encoder('shuffle',seed);
const base=create('base',seed),ref=new Corrected(64,'suppress');
for(const [i,key] of s.keys.slice(0,40).entries()){
  const cached=features(stores,key,seed);
  for(const [name,store] of Object.entries(stores)){
    if(store.cfg)assert.deepEqual(cached[name],store.code(key));
  }
  assert.deepEqual(cached.base.slice().sort(),reference(key));
  assert.deepEqual(cached.shuffle.slice().sort(),control(key));
  base.write(key,s.old[i]);
  ref.write(reference(key),s.old[i]);
}
for(let i=0;i<10;i++){
  const label=(s.old[i]+1)%48;
  base.write(s.keys[i],label,true);
  ref.write(reference(s.keys[i]),label,true);
}
assert.deepEqual(base.weights,ref.weights);
for(const name of ['full','finger']){
  const t=create(name,seed);
  for(const [i,key] of ['ёж','еж','🦋','ёж уехал','A','a','ёжик','кофе','кофе '].entries()){
    assert(t.write(key,i));assert.equal(t.read(key),i);
  }
  const written=[];
  for(const [i,k] of s.keys.entries()){
    const fits=!t.full||t.end+pack(k).length+2<=t.data.length;
    written[i]=t.write(k,s.old[i]);
    assert.equal(written[i],fits);
  }
  assert.equal(t.size,written.filter(Boolean).length+9);
  for(const [i,k] of s.keys.entries())assert.equal(t.read(k),written[i]?s.old[i]:-1);
  assert(t.write('ёж',47));assert.equal(t.read('ёж'),47);
}
console.log('OK: split isolation, budget, 0.1 encoder and weights, cached codes, full-load tables');

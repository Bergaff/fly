'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const graph=require('./graph.json');
const {topology,random32}=require('./topology');
const {Encoder,Memory,DenseMemory}=require('./memory');
const {workload,cat}=require('./benchmark');
const real=topology(graph);
function degrees(g) {
  const d=Array(g.columns).fill(0);
  for(const row of g.rows) {
    assert.equal(new Set(row).size,row.length);
    row.forEach(i=>d[i]++);
  }
  return d;
}
test('degree-preserving shuffle stays within hemispheres',()=>{
  assert.equal(real.columns,274);
  assert.equal(real.rows.length,3715);
  assert.equal(real.common,20280);
  for(const seed of [17,43,91,131,149,199]) {
    const g=topology(graph,seed);
    assert.deepEqual(degrees(real),degrees(g));
    assert.deepEqual(real.rows.map(r=>r.length),g.rows.map(r=>r.length));
    assert(g.common<real.common/5);
    g.rows.forEach((r,i)=>r.forEach(v=>assert.equal(i<1853,v<139)));
  }
});
test('retrieval uses key, never the updated value or a stored key table',()=>{
  const model=new Memory(real.rows.length),e=new Encoder(real,17);
  for(const s of ['a','b','c']) assert.equal(new Set(e.encode(s)).size,12);
  model.write(e.encode('a'),0);
  model.write(e.encode('b'),42);
  model.write(e.encode('a'),1,true);
  assert.equal(model.read(e.encode('a')).value,1);
  assert.equal(model.read(e.encode('b')).value,42);
  assert.equal(model.read(e.encode('c')).value,-1);
  assert.throws(()=>model.write(e.encode('a'),7000,true));
  assert.equal(model.read(e.encode('a')).value,1);
  model.write(e.encode('a'),2);
  assert.equal(model.read(e.encode('a')).value,-1);
  for(const seed of [17,43,91]) assert.deepEqual(cat(seed),{seed,before:'Барсик',after:'Марсик'});
});
test('compact and dense scoring agree under interference',()=>{
  const a=new Memory(40,8),b=new DenseMemory(40,8),rand=random32(42);
  for(let i=0;i<1000;i++) {
    const code=Array.from({length:12},(_,j)=>(i*7+j)%40);
    const v=Math.floor(rand()*8);
    a.write(code,v,i>100);b.write(code,v,i>100);
    assert.deepEqual(a.read(code),b.read(code));
  }
});
test('exactly 10,000 changed keys',()=>{
  const {old,target,changed}=workload(17);
  assert.equal(new Set(changed).size,10000);
  assert.equal(old.filter((v,i)=>target[i]!==v).length,10000);
});

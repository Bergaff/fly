'use strict';
const assert=require('node:assert/strict');
const {pattern,model}=require('./demo')(require('../fly-memory/graph.json'));
const a=model(),b=model();
assert.equal(a.predict(pattern(0)).guess,null);
assert.throws(()=>a.teach(Array(256).fill(0),0));
for(let i=0;i<12;i++)for(let j=0;j<4;j++){
  const p=pattern(j,i);
  const old=a.k();
  a.predict(p);
  assert.equal(old,a.k());
  const r=a.teach(p,j);
  assert.equal(r.added.ids.length,old);
  assert.ok([8,16,32,64].includes(r.next));
  assert.equal(new Set(r.added.ids).size,old);
  assert.ok(r.replay.seq<r.added.seq||a.count===1);
  assert.ok(!a.buffer.includes(r.dropped));
  assert.deepEqual(b.teach(p,j),r);
}
assert.equal(a.buffer.length,32);
assert.deepEqual(a.buffer,b.buffer);
for(let j=0;j<4;j++)assert.equal(a.predict(pattern(j)).guess,j);
console.log('Demo OK');

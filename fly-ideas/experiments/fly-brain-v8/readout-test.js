'use strict';
const assert=require('node:assert/strict');
const {runs}=require('./readout.json'),models=require('./models.json').runs;
const {network}=require('./memory'),{winner}=require('../fly-brain-v6/memory');
const {names,fresh,zeroReader,modes}=require('./readout');
const {score,hash,replay}=require('./run');
const {pairs,lists}=require('./task');
assert.equal(new Set([...Object.values(lists).flat(),...names]).size,24);
let total=0;
runs.forEach((r,i)=>{
  const model=models[i],env=fresh(model);
  assert.equal(model.seed,r.seed);assert.equal(hash(model.weights),r.weights);
  for(const d of [24,60]){
    const samples=pairs(r.seed+400000,d),row=r.cases[d];
    assert.equal(hash(samples),row.hash);
    for(const mode of modes){
      const {rows,...summary}=row.models[mode];
      assert.deepEqual(score(samples,rows),summary);
      assert.equal(rows.length,samples.length);
      const raw=network(mode==='zero'?'full':mode,env);
      const net=['zero','shuffle','passive'].includes(mode)?zeroReader(raw,winner):raw;
      const k=d+i;
      for(const remove of [false,true]){
        const a=replay(net,samples[k],remove).answers;
        assert.deepEqual(a,rows[k].answers[+remove]);
      }
      total+=54*rows.length;
    }
  }
  // Controlled pair of different target names. They must converge after a hard removal.
  for(const mode of ['full','rounded']){
    const net=network(mode,env);
    for(let id=0;id<8;id++){
      net.reset();net.step([0,0,0,id]);net.step([1,4,0,8]);
      assert.ok(net.activity(0).every(v=>v===0));
      for(let j=0;j<60;j++)net.step([2,j%2,0,j%8]);
      assert.ok(net.activity(0).every(v=>v===0));
    }
  }
});
console.log(total,'fresh answers checked, separate readouts reproduced');

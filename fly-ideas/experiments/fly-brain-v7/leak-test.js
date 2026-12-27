'use strict';
const assert=require('node:assert/strict');
const {example,runs}=require('./leak.json'),models=require('./models.json').runs;
const {network,setup,predict}=require('./memory');
const {names,fresh,filtered,testPair}=require('./leak');
const {score,hash}=require('./run');
const {pairs,lists}=require('./shifts');
assert.equal(new Set([...Object.values(lists).flat(),...names]).size,24);
const p=pairs(7103,'novel',24)[44];
const demo=network('full',filtered(setup(models[0],'novel')));
assert.deepEqual(example,[predict(demo,p.hold),predict(demo,p.change)]);
let total=0;
runs.forEach((r,i)=>{
  const model=models[i],env=fresh(model),cut=filtered(env);
  assert.equal(model.seed,r.seed);assert.equal(hash(model.weights),r.weights);
  env.gates.forEach((row,s)=>row.forEach((g,a)=>g.forEach((v,q)=>{
    assert.equal(cut.gates[s][a][q],v<.5?0:v);
  })));
  for(const n of [24,60]){
    const samples=pairs(r.seed+400000,'fresh',n),row=r.cases.fresh[n],m=row.models;
    assert.equal(hash(samples),row.hash);
    for(const mode of ['full','filtered','hard']){
      const {answers,...summary}=m[mode];
      assert.deepEqual(score(samples,answers),summary);
      assert.equal(answers.length,samples.length);
      const net=mode==='filtered'?network('full',cut):network(mode,env);
      const k=n+i;
      assert.deepEqual([predict(net,samples[k].hold),predict(net,samples[k].change)],answers[k]);
      total+=6*answers.length;
    }
    samples.forEach((p,k)=>{
      const old=testPair(p,m.full.answers[k]),now=testPair(p,m.filtered.answers[k]);
      assert.equal(row.fixed.includes(k),!old&&now);
      assert.equal(row.lost.includes(k),old&&!now);
    });
  }
});
console.log(total,'extra answers and paired changes OK');

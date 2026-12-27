'use strict';
require('./check');
const assert=require('node:assert/strict');
const {runs}=require('./models.json');
const {seeds,lists,lengths,pairs,valid}=require('./task');
const {network,setup,predict,modes,winner}=require('./memory');
const {hash,score}=require('./run');
const graph=require('../fly-brain-v5/recurrent.json');
const results=require('./results.json').runs;
assert.deepEqual(runs.map(m=>m.seed),seeds);
assert.deepEqual(results.map(r=>r.seed),seeds);
assert.equal(new Set(Object.values(lists).flat()).size,16);
assert.equal(winner([1,1]),-1);assert.equal(winner([0,1]),1);
let responses=0;
runs.forEach((model,index)=>{
  const result=results[index];
  assert.equal(result.weights,hash(model.weights));
  for(const list of Object.keys(lists)){
    const env=setup(model,list);
    env.inputs.forEach(row=>assert.equal(new Set(row).size,64));
    for(const length of lengths){
      const samples=pairs(model.seed,list,length),data=result.cases[list][length];
      assert.equal(samples.length,128);assert.equal(hash(samples),data.hash);
      for(const row of samples){
        const {hold,change,i,j,first,next}=row;
        assert.ok(i<j);assert.notEqual(first,next);
        assert.equal(hold.length,length);assert.equal(change.length,length);
        assert.deepEqual(hold.filter(valid),[hold[i]]);
        assert.deepEqual(change.filter(valid),[hold[i],change[j]]);
        assert.equal(hold[i][2],first);assert.equal(hold[j][2],next);
        assert.equal(change[j][2],next);
        hold.forEach((event,k)=>{if(k!==j)assert.deepEqual(event,change[k]);});
      }
      for(const mode of modes){
        const {answers,...summary}=data.models[mode];
        assert.equal(answers.length,samples.length);
        for(const row of answers)assert.ok(row.length===2&&row.every(i=>Number.isInteger(i)&&i>=-1&&i<8));
        assert.deepEqual(summary,score(samples,answers));
        if(mode==='rule')assert.equal(summary.both,128);
        if(['first','last','constant'].includes(mode))assert.equal(summary.both,0);
        const net=network(mode,env);
        const k=(index+length)%128,p=samples[k];
        assert.deepEqual([predict(net,p.hold),predict(net,p.change)],answers[k]);
        assert.equal(predict(net,p.hold),answers[k][0]);
        responses+=answers.length*2;
      }
    }
  }
});
// Compare sparse updates with a dense reference including clamping, mixing and ties.
const env=setup(runs[0],'novel'),net=network('full',env);
net.reset();
let x=new Float64Array(3715);
for(const [s,a,id] of pairs(seeds[0],'novel',24)[0].change){
  net.step([s,a,id]);
  const next=x.map(v=>.8*v),g=env.g[s][a];
  for(let i=0;i<x.length;i++)if(x[i])for(const j of graph.targets[i])
    next[j]+=env.full.gain[j]*x[i];
  for(let i=0;i<x.length;i++)next[i]=(1-g)*Math.min(1,next[i]);
  for(const i of env.inputs[id])next[i]+=g;
  const top=Array.from(next.keys()).sort((i,j)=>next[j]-next[i]||i-j).slice(0,128);
  const sparse=net.activity();
  x.fill(0);
  for(const i of top)x[i]=next[i];
  for(let i=0;i<x.length;i++)assert.ok(Math.abs(sparse[i]-x[i])<1e-10);
}
console.log(responses,'responses checked, pairs, graph dynamics and model resets OK');

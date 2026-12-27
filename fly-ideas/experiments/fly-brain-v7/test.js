'use strict';
require('./check');
const assert=require('node:assert/strict');
const {seeds,lists,settings,pairs,valid}=require('./shifts');
const {network,setup,predict,modes}=require('./memory');
const {hash,score}=require('./run');
const {runs}=require('./models.json'),results=require('./results.json').runs;
assert.deepEqual(runs.map(m=>m.seed),seeds);
assert.deepEqual(results.map(r=>r.seed),seeds);
assert.equal(new Set(Object.values(lists).flat()).size,16);
let responses=0;
runs.forEach((model,index)=>{
  const result=results[index];
  assert.equal(result.weights,hash(model.weights));
  for(const [list,lengths] of Object.entries(settings)){
    const env=setup(model,list);
    env.inputs.forEach(row=>assert.equal(new Set(row).size,64));
    for(const n of lengths){
      const samples=pairs(model.seed,list,n),data=result.cases[list][n];
      assert.equal(samples.length,96);assert.equal(hash(samples),data.hash);
      for(const row of samples){
        const {target,before,after,hold,change,writes,edit}=row;
        assert.ok(writes[target]<edit);
        assert.equal(new Set([...before,...after]).size,4);
        assert.equal(hold.length,n);assert.equal(change.length,n);
        assert.deepEqual(hold[edit],[2,1,target,after[target]]);
        assert.deepEqual(change[edit],[1,1,target,after[target]]);
        hold.forEach((event,k)=>{if(k!==edit)assert.deepEqual(event,change[k]);});
        for(const [events,y] of [[hold,before],[change,after]]){
          const truth=[-1,-1,-1];
          for(let q=0;q<3;q++)assert.equal(events.filter(e=>e[2]===q).length,n/3);
          for(const e of events)if(valid(e))truth[e[2]]=e[3];
          assert.deepEqual(y,truth);
        }
      }
      for(const mode of modes){
        const {answers,...summary}=data.models[mode];
        assert.equal(answers.length,samples.length);
        for(const row of answers)assert.ok(row.length===2&&row.every(a=>a.length===3&&a.every(i=>Number.isInteger(i)&&i>=-1&&i<8)));
        assert.deepEqual(summary,score(samples,answers));
        const count=['correct','falseWrite','stale','cross','refused','other'].reduce((s,k)=>s+summary[k],0);
        assert.equal(count,576);
        assert.equal(summary.byTarget.reduce((a,b)=>a+b),summary.perfect);
        if(mode==='rule')assert.equal(summary.perfect,96);
        if(mode==='single')assert.equal(summary.perfect,0);
        const net=network(mode,env);
        const k=(index+n)%96,p=samples[k];
        assert.deepEqual([predict(net,p.hold),predict(net,p.change)],answers[k]);
        for(const q of [2,0,1])assert.equal(net.read(q),answers[k][1][q]);
        assert.deepEqual(predict(net,p.hold),answers[k][0]);
        responses+=answers.length*6;
      }
    }
  }
});
const example={target:0,before:[1,2,3],after:[4,2,3]};
const errors=score([example],[[[4,3,-1],[1,6,3]]]);
assert.deepEqual([errors.falseWrite,errors.stale,errors.cross,errors.refused,errors.other,errors.correct,errors.spill],[1,1,1,1,1,1,1]);
const env=setup(runs[0],'novel'),net=network('full',env);
net.reset();net.step([0,0,2,5]);
for(let q=0;q<3;q++){
  const x=net.activity(q);
  assert.equal(x.filter(Boolean).length,64);
  for(const i of env.inputs[5])assert.equal(x[i],env.gates[2][0][q]);
}
console.log(responses,'responses checked, pairs, error accounting and query order OK');

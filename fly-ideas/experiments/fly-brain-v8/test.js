'use strict';
require('./check');
const assert=require('node:assert/strict');
const {seeds,lists,delays,pairs,allowed,empty}=require('./task');
const {network,setup,predict,modes}=require('./memory');
const {hash,score,replay,truth}=require('./run');
const {runs}=require('./models.json'),results=require('./results.json').runs;
assert.deepEqual(runs.map(m=>m.seed),seeds);
assert.deepEqual(results.map(r=>r.seed),seeds);
assert.equal(new Set(Object.values(lists).flat()).size,16);
let responses=0;
runs.forEach((model,index)=>{
  const result=results[index],env=setup(model,'novel');
  assert.equal(result.weights,hash(model.weights));
  env.inputs.forEach((row,i)=>assert.equal(new Set(row).size,i===8?0:64));
  for(const d of delays){
    const samples=pairs(model.seed,d),data=result.cases[d];
    assert.equal(samples.length,96);assert.equal(hash(samples),data.hash);
    for(const p of samples){
      const {target,other,unused,hold,remove,ends,names}=p;
      assert.deepEqual([target,other,unused].sort(),[0,1,2]);
      assert.equal(new Set(names).size,4);
      assert.equal(ends[5]-ends[4],d);
      assert.equal(hold.length,remove.length);assert.equal(ends.at(-1),hold.length);
      hold.forEach((event,k)=>{
        if(k===ends[4]-1){
          assert.deepEqual(event,[2,4,target,empty]);
          assert.deepEqual(remove[k],[1,4,target,empty]);
        }else assert.deepEqual(event,remove[k]);
      });
      for(const deleting of [false,true]){
        const ref=truth(p,deleting),events=deleting?remove:hold;
        const state=[8,8,8];let i=0;
        ends.forEach((end,j)=>{
          while(i<end){
            const e=events[i++];
            assert.equal(e[1]===4,e[3]===empty);
            if(allowed(e))state[e[2]]=e[3];
          }
          assert.deepEqual(state,ref[j]);
        });
      }
    }
    for(const m of modes){
      const {rows,...summary}=data.models[m];
      assert.equal(rows.length,96);
      for(const {answers,audit} of rows){
        assert.equal(answers.length,2);
        for(const h of answers){
          assert.equal(h.length,9);
          for(const row of h)assert.ok(row.length===3&&row.every(i=>Number.isInteger(i)&&i>=-1&&i<=8));
          if(!d)assert.deepEqual(h[4],h[5]);
        }
        if(['rule','split'].includes(m))assert.equal(audit.length,0);
        else assert.equal(audit.length,2);
      }
      assert.deepEqual(summary,score(samples,rows));
      const count=['correct','ghost','missing','refused','wrong'].reduce((s,k)=>s+summary[k],0);
      assert.equal(count,96*54);
      assert.equal(summary.nullN,96*24);
      assert.equal(summary.byTarget.reduce((a,b)=>a+b),summary.perfect);
      if(m==='rule')assert.equal(summary.perfect,96);
      const net=network(m,env),k=(index+d)%96;
      for(const remove of [true,false]){
        const answer=replay(net,samples[k],remove);
        assert.deepEqual(answer.answers,rows[k].answers[+remove]);
        if(remove)assert.deepEqual(answer.audit,rows[k].audit);
        for(const q of [2,0,1])assert.equal(net.read(q),answer.answers.at(-1)[q]);
      }
      responses+=rows.length*54;
    }
  }
  // With the fixed binary gate, check erasure even if the same name is stored elsewhere.
  for(const mode of ['full','rounded']){
    const net=network(mode,env);
    assert.deepEqual(predict(net,[]),[8,8,8]);
    for(const q of [0,1,2]){
      const other=(q+1)%3;
      for(let id=0;id<8;id++){
        predict(net,[[0,0,q,id],[1,0,other,id],[2,4,q,8]]);
        assert.equal(net.read(q),id);
        net.step([1,4,q,8]);
        assert.equal(net.read(q),8);assert.ok(net.activity(q).every(v=>v===0));
        assert.equal(net.read(other),id);
        net.step([1,4,q,8]);assert.equal(net.read(q),8);
        net.step([0,1,q,(id+1)%8]);assert.equal(net.read(q),(id+1)%8);
      }
    }
  }
});
console.log(responses,'answers, independent labels, paired histories, blank states and reset OK');

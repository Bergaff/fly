'use strict';
const assert=require('node:assert/strict');
const {runs}=require('./budget.json'),models=require('./models.json').runs;
const {setup,predict}=require('./memory'),{partition,modes,network}=require('./budget');
const {score,hash}=require('./run'),{pairs}=require('./shifts');
const graph=require('../fly-brain-v5/recurrent.json');
let responses=0;
runs.forEach(({seed,info,added,cases},i)=>{
  assert.equal(seed,models[i].seed);
  const p=partition(seed),env=setup(models[i],'novel');
  assert.equal(added,info.cluster.edges-info.random.edges);
  assert.ok(added>0);
  for(const [a,b] of [[0,graph.split],[graph.split,3715]]){
    assert.deepEqual(p.cluster.slice(a,b).sort(),p.random.slice(a,b).sort());
  }
  for(const mode of modes){
    const net=network(mode,env,p);
    assert.deepEqual(net.stats,info[mode]);
    assert.deepEqual(net.stats.sizes,[1239,1238,1238]);
    assert.ok(net.stats.minCode>0);
    for(const n of [24,60]){
      const samples=pairs(seed,'novel',n),row=cases.novel[n];
      assert.equal(hash(samples),row.hash);
      const {answers,...summary}=row.models[mode];
      assert.equal(answers.length,samples.length);
      assert.deepEqual(score(samples,answers),summary);
      responses+=answers.length*6;
      const k=n+i;
      assert.deepEqual(predict(net,samples[k].hold),answers[k][0]);
      net.reset();
      for(const event of samples[k].change){
        net.step(event);
        const counts=[0,0,0];
        net.activity().forEach((v,j)=>{
          if(v>0)counts[net.group[j]]++;
          assert.ok(v>=0&&v<=1);
        });
        assert.ok(counts.every(c=>c<=42));
      }
      assert.deepEqual([0,1,2].map(q=>net.read(q)),answers[k][1]);
    }
  }
});
console.log(responses,'budget answers, partition sizes, cut gains and activation caps OK');

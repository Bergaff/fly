'use strict';
const assert=require('node:assert/strict');
const {setup,network,predict}=require('./memory');
const {allowed,empty}=require('./task');
let maxError=0;
for(const model of require('./models.json').runs){
  assert.deepEqual(model.counts,{gate:3048,split:3045});
  const env=setup(model,'known'),{check}=model;
  for(const name of ['gate','split']){
    const net=network(name==='gate'?'compact':name,env);
    check.rows.forEach((xs,i)=>{
      const q=check.q[i],state=predict(net,xs);
      assert.equal(xs.filter(e=>allowed(e)&&e[2]===q).at(-1)?.[3]??empty,check.y[i]);
      const logits=net.logits(q),ref=check.logits[name][i];
      assert.equal(state[q],ref.indexOf(Math.max(...ref)));
      for(let j=0;j<9;j++)maxError=Math.max(maxError,Math.abs(logits[j]-ref[j]));
    });
  }
}
console.log('Maximum deviation from torch logits',maxError);
assert.ok(maxError<1e-4);

'use strict';
const assert=require('node:assert/strict');
const {runs}=require('./models.json');
const {gru,gate}=require('./memory');
let maxError=0;
for(const {weights,check,counts} of runs){
  assert.deepEqual(counts,{gate:1279,gru:1282});
  const direct=gru(weights.gru);
  check.x.forEach((xs,i)=>{
    const memory=new Float64Array(8);
    direct.reset();
    for(const x of xs){
      const s=x.indexOf(1),a=x.indexOf(1,3)-3;
      const g=gate(weights.gate,s,a);
      for(let j=0;j<8;j++)memory[j]=(1-g)*memory[j]+g*x[7+j];
      direct.step(s,a,x.slice(7));
    }
    const y=direct.read();
    for(let j=0;j<8;j++){
      maxError=Math.max(maxError,Math.abs(y[j]-check.logits.gru[i][j]),
        Math.abs(10*memory[j]-check.logits.gate[i][j]));
    }
  });
}
console.log('Maximum deviation from torch logits',maxError);
assert.ok(maxError<1e-4);

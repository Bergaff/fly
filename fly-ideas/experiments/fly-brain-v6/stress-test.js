'use strict';
const assert=require('node:assert/strict');
const {runs}=require('./stress.json');
const {seeds,valid}=require('./task');
const {modes,delays,stream}=require('./stress');
assert.deepEqual(runs.map(r=>r.seed),seeds);
let total=0;
for(const kind of ['repeat','cycle'])for(const m of modes)for(const r of runs){
  const group=r.cases[m][kind];
  for(const d of delays){
    let h=0,c=0,b=0,k=0;
    for(let i=0;i<8;i++)for(let j=0;j<8;j++)if(i!==j){
      const [x,y]=group[d].answers[k++];
      h+=+(x===i);c+=+(y===j);b+=+(x===i&&y===j);
      if(r===runs[0]&&m==='full'&&d===0){
        const a=stream(i,j,false,kind==='cycle'),z=stream(i,j,true,kind==='cycle');
        assert.equal(a.length,130);assert.deepEqual(a.slice(2),z.slice(2));
        assert.equal(a.filter(valid).length,1);assert.equal(z.filter(valid).length,2);
        const names=new Set(a.slice(2).map(e=>e[2]));
        assert.equal(names.size,kind==='cycle'?6:1);
        assert.ok(!names.has(i)&&!names.has(j));
      }
    }
    const {answers,...rest}=group[d];
    assert.equal(answers.length,k);
    assert.deepEqual(rest,{hold:h,change:c,both:b,n:56});total+=2*k;
  }
}
console.log(total,'stress responses checked');

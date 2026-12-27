'use strict';
// Post hoc explanation of the clean errors. Fixed weights and the same recorded inputs.
const assert=require('node:assert/strict');
const {task,bank}=require('./inputs'),{models}=require('../fly-brain-v9/run');
const {ideal}=require('../fly-brain-v9/joint');
const {runs}=require('./results.json');
function trace(){
  const errors=[];
  for(const [index,r] of runs.entries()){

    const i=index%6,{main}=bank(r.d,i);
    for(const [k,p] of main.clean.entries()){
      const code=r.main.clean.full[k],expected=ideal(p);
      if(code===expected)continue;
      const mistakes=[...code].flatMap((a,x)=>a===expected[x]?[]:[{
        copy:Math.floor(x/27),point:Math.floor(x%27/3)+1,slot:x%3,expected:+expected[x],answer:+a}]);
      errors.push({d:r.d,seed:r.seed,pair:k+1,mistakes});
    }
  }
  assert.equal(errors.length,4);
  const {main}=bank(1,1),p=main.clean[3],slot=p.other,lab=require('./engine')(task(1));
  const series={};
  for(const m of ['full','passive']){
    const env=lab.prepare(models[1],m),net=env.room('clean');
    net.reset(p.noiseSeed);
    series[m]=[];
    for(const [j,event] of p.streams[1].entries()){
      net.step(event);
      const tick=j+1,point=p.ends.indexOf(tick);
      if(point>=0)assert.equal(net.read(slot),+runs[7].main.clean[m][3][27+3*point+slot]);
      if(tick<p.ends[3]||tick>p.ends[6])continue;
      const x=net.activity(slot),scores=[3,4].map(id=>10*env.enc.refs[id].reduce((sum,q)=>sum+x[q],0)/64);
      series[m].push({tick,point:point<0?null:point+1,answer:net.read(slot),scores});
    }
  }
  return {errors,series};
}
if(require.main===module)console.log(JSON.stringify(trace(),null,2));
module.exports={trace};

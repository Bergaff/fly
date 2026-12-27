'use strict';
const assert=require('node:assert/strict');
const {task,bank,manifest}=require('./inputs');
const {models,evaluate}=require('../fly-brain-v9/run');
const prior=require('../fly-brain-v9/task');
const {hash}=require('../fly-brain-v8/run');
const {methods,levels}=require('../fly-brain-v9/joint');
const baseline=require('../fly-brain-v9/results.json').runs;
const combined=require('../fly-brain-v9/joint.json').runs;
const gen=require('./generator')(require('../fly-brain-v8/task'),require('../fly-memory/topology').random32,prior.names);
const {modes,prepare}=require('./engine')(gen);
function preflight(){
  require('./adapters').verify();
  assert.deepEqual(manifest(),require('./manifest.json'));
  for(const [i,model] of models.entries()){
    const {seed}=model;
    assert.equal(hash([model.weights,model.original]),baseline[i].weights);
    for(const c of prior.external)assert.equal(hash(gen.scenarios(seed,c)),baseline[i].cases[c].hash);
    assert.equal(hash(gen.scenarios(seed,'typo50',1)),combined[i].hash);
    for(let d=0;d<3;d++){
      const {main,joint,record}=bank(d,i);
      assert.equal(record.seed,seed);
      assert.notEqual(record.hashes.joint,record.hashes.typo50);
      for(const ps of [...Object.values(main),joint]){
        assert.equal(ps.length,24);
        for(const p of ps){
          assert.equal(p.ends.length,9);assert.equal(p.ends[5]-p.ends[4],24);
          p.streams[0].forEach((a,t)=>{
            const b=p.streams[1][t];
            if(t===p.ends[4]-1&&a){assert.deepEqual(a,[2,4,p.target,'']);assert.deepEqual(b,[1,4,p.target,'']);}
            else assert.deepEqual(a,b);
          });
        }
      }
      for(const [k,p] of main.clean.entries())p.streams[0].forEach((event,t)=>{
        const get=c=>main[c][k].streams[0][t];
        if(!get('drop5'))assert.equal(get('drop15'),null);
        for(const c of ['drop5','drop15'])if(get(c))assert.deepEqual(get(c),event);
        for(const c of ['typo25','typo50','typo100']){
          const v=get(c);
          assert.deepEqual(v.slice(0,3),event.slice(0,3));
          if(c==='typo100')assert.equal(v[3]!==event[3],!!event[3]);
          if(event[3]!==v[3])assert.deepEqual(v,get(c==='typo25'?'typo50':'typo100'));
        }
      });
    }
  }
  // Old vocabulary and old streams only. Compare one complete pair per condition and method.
  for(const mode of Object.keys(modes)){
    const env=prepare(models[0],mode);
    for(const c of prior.external){
      const ps=gen.scenarios(models[0].seed,c).slice(0,1);
      assert.equal(evaluate(env,c,ps).codes[0],baseline[0].cases[c].models[mode].codes[0]);
    }
    if(methods.includes(mode))for(const c of levels)for(const flag of [false,true]){
      const ps=gen.scenarios(models[0].seed,'typo50',1).slice(0,1);
      const r=evaluate({room:()=>env.room(c,flag)},c,ps);
      assert.equal(r.codes[0],combined[0].cases[c].models[mode+(flag?'Safe':'')].codes[0]);
    }
  }
  console.error('Frozen inputs verified, 0.9 parity OK');
}
if(require.main===module)preflight();
module.exports={preflight};

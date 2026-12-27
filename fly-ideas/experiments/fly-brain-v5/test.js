'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {digest,weightHash,testMode}=require('./run');
const {Memory,setup,compete,rewire}=require('./network');
const {generate,trainOne}=require('./episodes');
const {permute,reciprocal}=require('./followup');
const {preserve,seeds}=require('./pairs');
const graph=require('./recurrent.json'),base=graph.targets;
const hash=name=>digest(fs.readFileSync(name,'utf8').replace(/\r\n/g,'\n'));
assert.equal(hash('../fly-memory/graph.json'),graph.graphHash);
assert.equal(base.length,3715);
assert.equal(base.flat().length,25318);
assert.equal(reciprocal(base),12032);
function degrees(rows){
  const side=i=>Number(i>=graph.split);
  const counts=rows.map(()=>[0,0,0,0,0]);
  rows.forEach((row,i)=>{
    assert.equal(new Set(row).size,row.length);
    for(const j of row){
      assert.ok(j!==i&&Number.isInteger(j)&&j>=0&&j<rows.length);
      counts[i][side(j)]++;counts[j][2+side(i)]++;
      if(rows[j].includes(i))counts[i][4]++;
    }
  });
  return counts;
}
const expected=degrees(base);
for(const seed of seeds){
  const mixed=rewire(seed).targets;
  assert.deepEqual(degrees(mixed).map(r=>r.slice(0,4)),expected.map(r=>r.slice(0,4)));
  for(const variant of ['preserve','singlesMoved','pairsMoved']){
    const {targets}=preserve(seed,variant);
    assert.deepEqual(degrees(targets),expected);
    assert.notDeepEqual(targets,base);
    if(variant!=='preserve')base.forEach((row,i)=>{
      for(const j of row)if(base[j].includes(i)===(variant==='singlesMoved'))
        assert.ok(targets[i].includes(j));
    });
  }
}
const {p,targets}=permute(5303);
assert.equal(new Set(p).size,base.length);
base.forEach((row,i)=>{
  assert.equal(p[i]<graph.split,i<graph.split);
  assert.deepEqual(targets[p[i]],row.map(j=>p[j]).sort((a,b)=>a-b));
});
for(const size of [0,1,127,128,129,700,3715]){
  const values=Float64Array.from({length:size},(_,i)=>(i*31)%17+1);
  const active=Uint16Array.from(values,(_,i)=>size-i-1);
  const sorted=[...active].sort((a,b)=>values[b]-values[a]||a-b).slice(0,128);
  const n=compete(values,active,size,new Uint16Array(128));
  assert.deepEqual([...active.slice(0,n)].sort((a,b)=>a-b),sorted.sort((a,b)=>a-b));
  assert.equal(values.filter(Boolean).length,n);
}
const env=setup(5101,false),net=new Memory('full',env);
env.inputs.forEach(code=>assert.equal(new Set(code).size,64));
net.cue(0);
assert.equal(net.read().id,-1);
const old=net.x.slice(),ref=old.map(v=>.8*v);
for(const i of env.inputs[0])for(const j of base[i])ref[j]+=.55/env.real.degree[j];
for(const i of env.inputs[1])ref[i]+=.2;
const top=Array.from(ref.keys()).sort((a,b)=>Math.min(1,ref[b])-Math.min(1,ref[a])||a-b).slice(0,128);
net.step(1,.2);
assert.equal(net.size,128);
ref.forEach((v,i)=>assert.ok(Math.abs(net.x[i]-(top.includes(i)?Math.min(1,v):0))<1e-12));
for(const [mode,activity] of [['register',64],['passive',51.2],['reset',0]]){
  const m=new Memory(mode,env);
  m.cue(0);m.step(1,0);assert.ok(Math.abs(m.activity()-activity)<1e-9);
}
const hold=new Memory('noDecay',env);
hold.cue(0);hold.step(1,0);
for(const i of env.inputs[0])assert.equal(hold.x[i],1);
for(const mode of ['full','untrained']){
  const m=new Memory(mode,env);m.cue(0);
  assert.throws(()=>m.feedback(true));
  assert.equal(m.choose(.4),3);
  assert.throws(()=>m.feedback(3));
  m.feedback(true);assert.throws(()=>m.feedback(true));
  assert.equal(m.read().id,mode==='full'?3:-1);
  m.choose(.2);m.cue(2);assert.throws(()=>m.feedback(false));
}
let total=0;
for(const file of ['results','followup','pairs']){
  for(const run of require('./'+file+'.json').runs){
    const data=generate(run.seed);
    assert.equal(digest(JSON.stringify(data)),run.hash);
    assert.equal(new Set(data.key).size,8);
    assert.equal(data.train.length,1024);assert.equal(data.test.length,128);
    for(const model of Object.values(run.models)){
      for(const group of Object.values(model.cases))for(const row of Object.values(group)){
        assert.equal(row.n,128);assert.equal(row.answers.length,row.n);
        assert.equal(row.refused,row.answers.filter(id=>id===-1).length);
        assert.equal(row.correct,row.answers.filter((id,i)=>id===data.key[data.test[i].cue]).length);
        total+=row.n;
      }
    }
  }
}
const data=generate(5101),expectedModel=require('./results.json').runs[0].models.full;
for(const row of data.train)trainOne(net,row,data.key);
assert.equal(weightHash(net),expectedModel.weights);
assert.deepEqual(testMode(net,data),expectedModel.cases);
assert.equal(weightHash(net),expectedModel.weights);
console.log('Graph, permutations, dynamics, binary reward, frozen readout and',total,'saved responses OK');

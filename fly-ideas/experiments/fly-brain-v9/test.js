'use strict';
const assert=require('node:assert/strict');
const {runs}=require('./results.json'),joint=require('./joint.json').runs;
const {score,truth,hash}=require('../fly-brain-v8/run');
const {models,replay}=require('./run');
const {names,external,conditions,scenarios}=require('./task');
const {prepare,modes,available,lookup}=require('./engine');
const {levels,methods,ideal}=require('./joint');
const {rank}=require('./selection');
const banks=require('../fly-brain-v3/banks');
const {reports}=require('./performance.json');
const {setup:setup8,network:network8}=require('../fly-brain-v8/memory');
const {zeroReader}=require('../fly-brain-v8/readout');
const {winner}=require('../fly-brain-v6/memory');
let total=0,maxError=0;
assert.equal(lookup('миа','edit'),-1);
assert.equal(lookup('миЛа'.toLowerCase(),'exact'),0);
assert.equal(lookup('жанн','edit'),4);
assert.equal(lookup('ина','edit'),-1);
function checkResult(ps,data){
  const {codes,lost,recovered,...summary}=data;
  assert.equal(codes.length,ps.length);
  const rows=codes.map(code=>{
    assert.match(code,/^[0-8-]{54}$/);
    return {answers:[0,1].map(k=>Array.from({length:9},(_,j)=>{
      const start=k*27+j*3;
      return [...code.slice(start,start+3)].map(v=>v==='-'?-1:+v);
    }))};
  });
  assert.deepEqual(score(ps,rows),summary);
  assert.equal(summary.perfect,codes.filter((code,i)=>code===ideal(ps[i])).length);
  assert.equal(summary.correct+summary.ghost+summary.wrong+summary.refused+summary.missing,54*ps.length);
  total+=54*ps.length;
}
for(const [i,model] of models.entries()){
  const {seed}=model,r=runs[i];
  assert.equal(seed,r.seed);assert.equal(r.weights,hash([model.weights,model.original]));
  const data=Object.fromEntries(conditions.map(c=>[c,scenarios(seed,c)]));
  for(const [c,ps] of Object.entries(data)){
    assert.equal(hash(ps),r.cases[c].hash);
    ps.forEach((p,k)=>{
      for(let b=0;b<2;b++)p.streams[b].forEach((event,t)=>{
        const clean=data.clean[k].streams[b][t];
        if(!event){
          assert.match(c,/^drop/);
          assert.equal(p.streams[1-b][t],null);
          if(c==='drop5')assert.equal(data.drop15[k].streams[b][t],null);
          return;
        }
        assert.equal(event[3],p.streams[1-b][t][3]);
        assert.deepEqual(event.slice(0,3),clean.slice(0,3));
        if(event[3]!==clean[3]){
          assert.match(c,/^typo/);assert.notEqual(event[1],4);
          assert.deepEqual(event,data.typo100[k].streams[b][t]);
          if(c==='typo25')assert.deepEqual(event,data.typo50[k].streams[b][t]);
        }
      });
      if(!external.includes(c))assert.deepEqual(p,data.clean[k]);
    });
  }
  for(const m of Object.keys(modes)){
    const prepared=prepare(model,m);
    if(['perm','alpn','random'].includes(m)){
      const old=banks.create(({perm:'shuffle',alpn:'base',random:'random'})[m],seed);
      for(const name of names)assert.deepEqual(prepared.enc.encode(name.toLowerCase()).ids,old.code(name.toLowerCase()).sort());
    }
    const report=reports[m];
    if(seed===require('./performance.json').seed){
      const codes=r.cases.typo50.models[m].codes.join('');
      const checksum=[...codes].reduce((sum,v)=>sum+(v==='-'?-1:+v),0);
      for(const row of Object.values(report.load))assert.equal(row.checksum,checksum);
    }
    assert.equal(prepared.fixed,report.fixed);
    for(const n of [3,12,48])assert.equal(report.load[n].total,prepared.fixed+(n/3)*prepared.room('clean').stored);
    for(const c of conditions){
      const ps=data[c],res=r.cases[c].models[m];
      assert.equal(!!res,available(m,c));
      if(!res)continue;
      checkResult(ps,res);
      if(i===0||c==='typo50'){
        const k=(i+conditions.indexOf(c))%24,net=prepared.room(c);
        const code=[0,1].map(b=>replay(net,ps[k],b)).flat(2).map(v=>v===-1?'-':v).join('');
        assert.equal(code,res.codes[k]);
      }
    }
  }
  // The target lists change between training and test. Numeric input identities stay the same.
  const gate=prepare(model,'direct'),gru=prepare(model,'gru').room('clean');
  const mem=require('../fly-brain-v8/memory');
  for(const [j,xs] of model.check.rows.entries()){
    const q=model.check.q[j],y=new Float64Array(8);gru.reset(1);
    for(const [s,a,t,id] of xs){
      const g=mem.gate(model.weights.gate,s,a,t)[q];
      assert.equal(gate.gates[3*s+t][a][q],+(g>=.5));
      for(let k=0;k<8;k++)y[k]=y[k]*(1-g)+g*Number(k===id);
      gru.step([s,a,t,names[id]?.toLowerCase()??'']);
    }
    for(const [key,output] of [['gate',[...y,.5].map(v=>10*v)],['split',gru.logits(q)]]){
      output.forEach((v,k)=>maxError=Math.max(maxError,Math.abs(v-model.check.logits[key][j][k])));
    }
  }
  const ps=scenarios(seed,'typo50',1);
  assert.equal(joint[i].hash,hash(ps));assert.notEqual(joint[i].hash,r.cases.typo50.hash);
  for(const m of methods)for(const c of levels)for(const flag of [false,true]){
    const key=m+(flag?'Safe':''),result=joint[i].cases[c].models[key];
    checkResult(ps,result);
    const base=joint[i].cases.clean.models[key];
    assert.equal(result.perfect,base.perfect+result.recovered-result.lost);
    if(c==='clean')assert.deepEqual(result.codes,joint[i].cases.clean.models[m].codes);
  }
  // Original 0.8 reference for a clean rollout, including ordered tie breaking.
  if(i===0){
    const env=setup8(model,'novel'),original=prepare(model,'full');
    env.inputs=[...original.enc.refs,[]];
    const net=original.room('clean'),ref=zeroReader(network8('full',env),winner);
    net.reset(1);ref.reset();
    for(const e of data.clean[0].streams[1]){
      const [s,a,t,name]=e;
      net.step(e);ref.step([s,a,t,name?names.map(n=>n.toLowerCase()).indexOf(name):8]);
      for(let q=0;q<3;q++){
        assert.equal(net.read(q),ref.read(q));
        const old=ref.activity(q),fresh=net.activity(q);
        const delta=fresh.reduce((d,x,j)=>Math.max(d,Math.abs(x-old[j])),0);
        assert.ok(delta<1e-12,'delta '+delta);
      }
    }
  }
}
for(const c of conditions)for(const m of Object.keys(runs[0].cases[c].models))require('./diagnostics').audit(c,m);
assert.ok(maxError<1e-4);
for(const bio of [true,false])assert.ok(rank(runs,reports).some(r=>r.bio===bio&&r.eligible));
console.log(total,'answers checked, paired corruptions, baseline compatibility and resource accounting OK. Max torch error',maxError);

'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Plastic,rules}=require('./learner');
const {Corrected}=require('./correction');
const {fresh,schedule}=require('./stream');
const {experiment}=require('./run');
const {sha}=require('../fly-128/sample');
const {table,rows}=require('./stats');
const {compare}=require('./compare');
const x=Uint16Array.of(0,1),y=Uint16Array.of(2,3);

test('reward needs a verified winner, changes only the active weights',()=>{
  const model=new Plastic('both',4,4);
  assert.equal(model.read(x).id,-1);
  assert.equal(model.confirm(x,-1,true),false);
  model.write(x,1);model.write(y,3);
  const old=model.weights.slice();
  assert.equal(model.confirm(x,1,false),false);
  assert.deepEqual(model.weights,old);
  assert(model.confirm(x,1,true));
  assert.equal(model.read(x).scores[1],1.25);
  assert.equal(model.read(y).scores[3],1);
  assert.equal(model.read(y).scores[1],0);
  assert.equal(model.weights.length,16);
});
test('replacement weakens the old winner only on designated edits',()=>{
  for(const k of ['write','reward','forget','both']) {
    const m=new Plastic(k,4,4);
    m.write(x,0);
    for(let i=0;i<2;i++)m.confirm(x,0,true);
    const before=m.read(x).top;
    const r=m.write(x,1,true);
    assert.equal(r.previous,0);
    assert.equal(m.read(x).scores[0],m.forget?0:before);
    assert.equal(m.read(x).scores[1],1);
    assert.equal(m.read(x).id,m.forget?1:m.reward?0:-1);
    assert.equal(m.read(y).id,-1);
  }
  const m=new Plastic('both',4,4);
  m.write(x,1);m.write(x,2,false);
  assert.equal(m.read(x).id,-1);
});
test('softmax update, positive and negative corrections, no change on read',()=>{
  const m=new Plastic('softmax',4,4);
  m.write(x,2);
  assert.deepEqual([...m.read(x).scores],[-.25,-.25,.75,-.25]);
  m.write(x,1,true);
  const p=m.read(x).scores;
  for(const [key,neg,pos] of [['plain',0,0],['suppress',-.5,0],['boost',0,.5],['split',-.25,.25]]) {
    const b=new Corrected(4,key);b.write(x,2);b.write(x,1,true);
    const prev=b.weights.slice();
    const s=b.read(x).scores;
    assert(Math.abs(s[1]-p[1]-pos)<1e-6&&Math.abs(s[2]-p[2]-neg)<1e-6);
    assert.equal(s[0],p[0]);assert.deepEqual(prev,b.weights);
  }
});
test('no correct label passed on confirmation, no evaluation update',()=>{
  const events=[];
  const data=schedule(1201,32);
  const model={read(code){return {id:-1};},
    write(code,target,replace=false){events.push(['write',code,target,replace]);return {previous:-1,weakened:false};},
    confirm(...args){assert.equal(args.length,3);assert.equal(args[1],-1);assert.equal(args[2],false);events.push(['confirm',args[0]]);return false;}};
  const real=Array.from({length:2048},(_,i)=>i);
  experiment('real',32,{exact:{real},noisy:{real}},data,model);
  assert.equal(events.filter(x=>x[0]==='write').length,3072);
  assert.equal(events.filter(x=>x[0]==='confirm').length,1024);
  assert.deepEqual(events.slice(1024,2048).map(x=>x[1]),data.check);
});
test('stream partition and history audit',()=>{
  for(const [f,seeds] of [['results',[1117,1201,1301]],['followup',[1481,1543,1601]]]){
    const data=require('./'+f+'.json');
    assert.deepEqual(data.sets.map(s=>s.lang),['ru','en']);
    for(const s of data.sets){
      if(s.lang==='ru'||process.env.TEXT)assert.equal(fresh(s.lang,process.env.TEXT).hash,s.hash);
      assert.deepEqual(s.runs.map(r=>r.seed),seeds.flatMap(i=>[i,i]));
      for(const row of s.runs){
        const d=schedule(row.seed,row.classes);
        assert.equal(sha(JSON.stringify(d)),row.streamHash);
        assert.equal(new Set([...d.first,...d.rounds.flat()]).size,2048);
        assert.equal(new Set(d.rounds.flat()).size,1536);
        for(const round of d.rounds) {
          assert.equal(round.filter(i=>i>=1024).length,256);
          assert.equal(round.filter(i=>i>=512&&i<768).length,64);
          assert.equal(round.filter(i=>i>=768&&i<1024).length,64);
        }
        assert.equal(new Set(d.again).size,512);
        for(const i of d.again)assert.equal(new Set([d.labels[i],d.second[i],d.third[i]]).size,3);
        assert(d.check.every(i=>i>=256&&i<512||i>=768&&i<1024));
        for(const m of Object.values(row.models)) {
          assert.equal(m.start.N.n,0);
          assert.equal(m.confirmation.trials,1024);
          assert.deepEqual(m.rounds.map(r=>r.N.n),[256,512,768,1024]);
          assert.equal(m.events.edit.n,512);
          assert.equal(m.events.again.n,512);
          assert.equal(m.events.new.n,1024);
          for(const phase of [...m.rounds,m.typo,m.again]) for(const r of Object.values(phase)){
            assert(r.correct+r.refused+r.previous<=r.n);
            assert(r.retained<=r.initiallyRight);
          }
        }
      }
    }
  }
});
test('ablations match when inactive, dictionary upper bound, balanced weighting',()=>{
  for(const c of [32,128]){
    const all=rows(require('./results.json'),c),t=table(all);
    assert.equal(all.length,6);assert.equal(t.dictionary.balanced,100);
    assert.equal(t.dictionary.n,12288);
    for(const row of all){
      assert.deepEqual(Object.keys(row.models),rules);
      const {write,reward,forget,both}=row.models;
      assert.deepEqual(write.confirmed,forget.confirmed);
      assert.deepEqual(reward.confirmed,both.confirmed);
      assert.deepEqual(write.start,both.start);
      assert.equal(both.confirmation.updates,both.confirmation.hits);
    }
    const s=t.both;
    assert(Math.abs(s.balanced-(s.old+s.N+s.edit)/3)<1e-7);
    assert(Math.abs(s.overall-(s.old+s.edit+2*s.N)/4)<1e-7);
    assert.equal(compare(all,'both','both').both,0);
  }
});
test('new keys, common stream and per-record gains on independent check',()=>{
  const {reserved}=require('./holdout');
  const data=require('./holdout.json');
  for(const s of data.sets){
    if(s.lang==='ru'||process.env.TEXT){
      const d=reserved(s.lang,process.env.TEXT);
      assert.equal(s.hash,d.hash);
      const old=new Set(fresh(s.lang,process.env.TEXT).keys);
      assert.equal(d.keys.filter(k=>old.has(k)).length,0);
    }
    assert.deepEqual(s.runs.map(r=>r.seed),[1741,1741,1801,1801,1901,1901]);
    for(const row of s.runs){
      assert.equal(sha(JSON.stringify(schedule(row.seed,row.classes))),row.streamHash);
      for(const layout of ['real','shuffle']){
        const a=row.models[layout+'_plain'],b=row.models[layout+'_suppress'];
        assert.deepEqual(a.start,b.start);
        assert.deepEqual(a.confirmed,b.confirmed);
        for(const [k,groups] of Object.entries({old:'AB',edit:'CD',new:'N'})){
          const t=row.paired[layout][k];
          const count=m=>[...groups].reduce((n,g)=>n+m.rounds[3][g].correct,0);
          assert.equal(count(a),t.lost+t.both);assert.equal(count(b),t.fixed+t.both);
          assert.equal(t.fixed+t.lost+t.both+t.neither,k==='new'?1024:512);
        }
      }
    }
  }
});

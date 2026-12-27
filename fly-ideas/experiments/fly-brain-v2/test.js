'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {calibration,test,follow,sets,stream}=require('./data');
const {hash}=require('./run');
const {cutoff}=require('./calibrate');
const {Memory,Familiarity,PhraseReader,Bloom}=require('./memory');
const {encoder}=require('../fly-brain/brain');
const {summarize}=require('./stats');
const {train,test:phrases}=require('./language.json');
const all=Object.values(sets).flatMap(s=>Object.values(s).flat());
assert.equal(new Set(all).size,38912);
assert.equal(all.length,38912);
for(const seed of [...calibration,...test,...follow]){
  const {known,near,other}=sets[seed];
  assert.equal(other.length,1024);
  assert.equal(known.length,1024);
  assert.equal(near.length,1024);
  known.forEach((key,i)=>assert.equal(key.split(' ').slice(1).join(' '),near[i].split(' ').slice(1).join(' ')));
}
for(const t of Object.values(phrases).flat())assert(!train.includes(t));
assert(!/спрятан|положили/.test(train.join(' ')));
assert(cutoff(Array(100).fill(.25))>.25);
for(const file of ['reader','plain','extra']){
  const model=require('./'+file+'.json'),reader=new PhraseReader(model);
  reader.logits(model.check.ids).forEach((row,i)=>row.forEach((v,j)=>assert(Math.abs(v-model.check.logits[i][j])<1e-5)));
}
const reader=new PhraseReader(require('./extra.json'));
const encode=encoder('real',2801),f=new Familiarity();
const code=encode('мяч');
assert.equal(f.score('мяч',code),0);
f.learn('мяч',code);
assert.equal(f.score('мяч',code),1);
assert.equal(f.weights.byteLength+f.total.byteLength,951552);
const brain=new Memory(reader,encode,require('./limits.json').real.score.threshold);
assert.equal(brain.map,null);
assert.equal(brain.ask('Где красный зонт Анны?'),null);
assert(brain.remember('Синий зонт Анны лежит в шкафу.'));
assert.equal(brain.ask('Куда положили синий зонт Анны?'),'в шкафу');
const before=brain.trace.weights.slice();
brain.store('синий зонт анны','в машине',true);
assert.equal(brain.ask('Где спрятан синий зонт Анны?'),'в машине');
assert.equal(brain.ask('Где спрятан красный зонт Анны?'),null);
assert.deepEqual(before,brain.trace.weights);
assert.equal(brain.trace.count,1);
for(const size of [2048,8192]){
  const b=new Bloom(size);
  const keys=sets[2711].known;
  keys.forEach(k=>b.check(k,true));
  assert(keys.every(k=>b.check(k)));
}
for(const extra of [false,true]){
  const thresholds=extra?require('./limits.json'):require('./thresholds.json');
  const data=extra?require('./followup.json'):require('./results.json');
  assert.equal(hash(thresholds),data.thresholdHash);
  assert.equal(data.runs.length,12);
  for(const [layout,limits] of Object.entries(thresholds)){
    assert.deepEqual(data.runs.filter(r=>r.layout===layout).map(r=>r.seed),extra?follow:test);
    for(const limit of Object.values(limits))assert(limit.counts.every(n=>n<=20));
  }
  for(const r of [...data.runs,data.load]){
    assert.equal(hash(stream(r.seed)),r.digest);
    const {raw,score,gap,bloom,wide}=r.scores;
    assert.equal(raw.known.correct,bloom.known.correct);
    if(wide)assert.equal(raw.known.correct,wide.known.correct);
    for(const group of Object.keys(raw)){
      for(const row of [raw,score,gap,bloom,...(wide?[wide]:[])]){
        const g=row[group];
        assert(g.answers<=raw[group].answers);
        if(group!=='known')assert.equal(g.answers+g.correct,g.total);
      }
    }
    if(r.questions.full)assert.deepEqual(r.questions.full.base,score);
  }
  if(extra){
    const summary=summarize(data.runs,'real');
    assert.equal(summary.score.known.correct,3679);
    assert.equal(summary.score.near.answers+summary.score.other.answers,163);
    assert.equal(summary.wide.near.answers+summary.wide.other.answers,0);
    assert(data.single.every(row=>row.extra));
  }
}
const html=fs.readFileSync('brain.html','utf8');
for(const file of ['extra.json','followup.json'])assert(html.includes(fs.readFileSync(file,'utf8').trim()));
new Function(html.split('<script>')[1].split('</script>')[0]);
console.log('OK: 38,912 distinct keys, GRU parity, memory, edits, calibration, counts, embedded results');

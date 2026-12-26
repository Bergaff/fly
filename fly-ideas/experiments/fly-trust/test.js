'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {sha}=require('../fly-128/sample');
const {Ballot,logOdds,trustMethods}=require('./policy');
const {generate,decisions,scenarios}=require('./run');
const {runs}=require('./results.json');
const {pooled,paired}=require('./stats');
const vote=(b,author,value,origin=author)=>b.report({author,origin,value});
const make=method=>new Ballot(method,[76,68,60,52,44]);
assert.equal(logOdds(0),0);
assert.throws(()=>make('unknown'));
for(const method of ['majority','weighted','origin']){
  const b=make(method);
  assert.equal(vote(b,0,1),null);
  assert.equal(vote(b,0,1),null);
  assert.equal(vote(b,0,0),null);
  assert.equal(vote(b,1,0,0),method==='origin'?null:0);
  assert.equal(vote(b,1,0),0);
}
const tied=make('majority');
for(const i of [0,1,2])vote(tied,i,i%2);
assert.equal(vote(tied,3,1),null);
const weak=make('weighted');
vote(weak,3,1);
assert.equal(vote(weak,4,1),null);
const b=make('origin');
vote(b,0,1);
assert.equal(vote(b,1,1),1);
assert.equal(vote(b,1,1,0),null);
assert.equal(runs.length,6);
for(const run of runs){
  const base=generate(run.scheduleSeed,'independent');
  assert.deepEqual(run.history,base.history);
  for(const scenario of scenarios){
    const stream=generate(run.scheduleSeed,scenario),row=run.streams[scenario];
    assert.equal(sha(JSON.stringify(stream)),row.hash);
    for(const k of ['order','truth','initial','history'])assert.deepEqual(stream[k],base[k]);
    assert.equal(stream.truth.filter((v,i)=>v!==stream.initial[i]).length,512);
    const stories=Array.from({length:1024},()=>[]);
    for(const round of stream.rounds){
      assert.equal(new Set(round.map(([i])=>i)).size,1024);
      for(const [i,msg] of round)stories[i].push(msg);
    }
    for(const [i,story] of stories.entries()){
      assert.equal(new Set(story.map(m=>m.author)).size,5);
      if(['falseCopies','copies'].includes(scenario)){
        for(const m of story.slice(0,3)){
          assert.equal(m.origin,story[0].author);
          assert.equal(m.value,story[0].value);
          if(scenario==='falseCopies')assert.notEqual(m.value,stream.truth[i]);
        }
      }else assert(story.every(m=>m.author===m.origin));
    }
    for(const method of trustMethods){
      const actions=decisions({history:stream.history,rounds:stream.rounds},method);
      const dict=stream.initial.slice();
      let accepted=0;
      for(const [r,events] of actions.entries()){
        for(const [i,value] of events)if(value!==null){dict[i]=value;accepted++;}
        const correct=dict.slice(0,1024).filter((v,i)=>v===stream.truth[i]).length;
        for(const l of ['real','shuffle']){
          const s=row[l][method][r];
          assert.equal(s.dict,correct);
          assert.equal(s.accepted,accepted);
          assert(s.writes<=accepted&&s.falseLost<=s.falseN&&s.lost<=s.initialGood);
          assert(s.changed+s.stale<=512&&s.stable<=512&&s.quiet<=1024);
          assert.equal(s.correct,s.stable+s.changed);
          if(method==='freeze'||(r===0&&method!=='last'))assert.equal(s.writes,0);
          if(['independent','drift'].includes(scenario))assert.deepEqual(row[l].weighted[r],row[l].origin[r]);
        }
      }
    }
  }
}
assert.equal(pooled(runs,'independent','real','last',1).falseLost,767);
assert.equal(pooled(runs,'independent','real','weighted').correct,5799);
for(const l of ['real','shuffle']){
  assert(paired(runs,'independent',l,'weighted','majority').every(x=>x>0));
  assert(paired(runs,'copies',l,'origin','weighted').every(x=>x>0));
}
const html=fs.readFileSync('trust.html','utf8');
assert(html.includes(fs.readFileSync('results.json','utf8').trim()));
new Function(html.split('<script>')[1].split('</script>')[0]);
console.log('OK: ballots, 24 streams, dictionary replay, 1200 measurements, paired results and offline bundle');

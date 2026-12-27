'use strict';
require('./unit');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {digest,features}=require('./run');
const {stream,seeds,checkpoints}=require('./stream');
const {limit,extra,create,variants}=require('./banks');
const {summary,paired}=require('./stats');
const html=fs.readFileSync('brain.html','utf8');
for(const [file,ids,list] of [['results',seeds,variants],['extra',[3301,3331,3373],extra]]){
  const report=require('./'+file+'.json'),{runs}=report;
  assert(html.includes(JSON.stringify(report)));
  assert.deepEqual(report.source,['banks.js','stream.js','run.js'].map(f=>digest(fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n'))));
  assert.deepEqual(runs.map(r=>r.seed),ids);
  for(const run of runs){
    assert.equal(run.hash,digest(stream(run.seed)));
    assert.deepEqual(Object.keys(run.results),Object.keys(list));
    for(const [name,r] of Object.entries(run.results)){
      assert.equal(r.bytes,create(name,run.seed).bytes);
      assert(r.bytes<=limit);
      assert.deepEqual(r.checks.map(c=>c.n),checkpoints);
      let clips=0,rejected=0;
      for(const row of r.checks){
        assert(row.changed+row.stale<=row.n/4);
        assert(row.correct+row.refused<=row.n);
        assert(row.falseAnswers<=4096);
        assert(row.initial===r.checks[0].first&&row.lost<=row.initial);
        assert(row.first>=row.initial-row.lost&&row.first<=1024-row.lost);
        assert(row.last<=1024);
        assert(row.clips>=clips&&row.rejected>=rejected);
        if(['compact','finger'].includes(name)){
          assert.equal(row.correct,row.n);
          assert.equal(row.falseAnswers+row.rejected,0);
        }
        clips=row.clips;rejected=row.rejected;
      }
    }
  }
  const scores=summary(runs);
  if(file==='results'){
    assert.equal(scores.base.correct,21023);
    assert.equal(scores.four.correct,54180);
    for(const b of ['base','byte'])assert(paired(runs,'four',b).every(p=>p.first>0&&p.correct>0));
  }else{
    assert.equal(scores.scatter.correct,76216);
    assert(paired(runs,'scatter','four').every(p=>p.first>0&&p.correct>0));
  }
}
const seed=3301,s=stream(seed),stores={};
for(const name of Object.keys(extra))stores[name]=create(name,seed);
for(const key of s.keys.slice(0,100)){
  const codes=features(stores,key,seed);
  for(const [name,code] of Object.entries(codes)){
    assert.deepEqual(code,stores[name].code(key));
    assert.equal(new Set(code).size,64);
    assert(Math.max(...code)<4*3715);
  }
  assert.deepEqual(Array.from(codes.scatter,i=>i%3715),Array.from(codes.four));
}
const compact=stores.compact;
for(const [i,k] of s.keys.entries())assert(compact.write(k,s.old[i]));
for(const b of s.blocks)for(const i of b.edits)assert(compact.write(s.keys[i],s.truth[i],true));
for(const [i,k] of s.keys.entries())assert.equal(compact.read(k),s.truth[i]);
for(const k of s.unknown)assert.equal(compact.read(k),-1);
assert.equal(compact.size,32768);
assert.equal(compact.end,787862);
assert.equal(compact.write('з'.repeat(256),1),false);
new Function(html.split('<script>')[1].split('</script>')[0]);
console.log('OK: 6 streams, 180 checkpoints, compact table, row routing, source and report integrity');

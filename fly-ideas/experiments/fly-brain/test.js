'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {Reader}=require('./reader');
const {Brain,encoder}=require('./brain');
const {generate}=require('./stream');
const {summary}=require('./stats');
const {digest,experiment}=require('./run');
const {transfer}=require('./transfer');
const {runs,readerHash}=require('./results.json');
const model=require('./reader.json'),reader=new Reader(model);
assert.equal(readerHash,digest(model));
const out=reader.logits(model.check.ids);
for(const [i,row] of out.entries())row.forEach((v,j)=>assert(Math.abs(v-model.check.logits[i][j])<1e-5));
assert.equal(reader.parse(''),null);
const p=require('./patterns.json');
assert(p.testAsk.concat(p.testWrite).every(t=>!p.train.includes(t)));
const enc=encoder('real',2203);
const hist=[76,68,60,52,44];
const brain=new Brain(reader,enc,hist);
const first='Синий зонт Анны лежит в шкафу.',second='Синий зонт Анны теперь в машине.';
const q='Где синий зонт Анны?';
assert.equal(brain.ask(q),null);
assert(brain.remember(first));
assert.equal(brain.ask(q),'в шкафу');
const before=brain.net.weights.slice();
function submit(ids){brain.discuss(ids.map(author=>({author,text:second})));}
submit([0,0,0,0,0]);
assert.deepEqual(brain.net.weights,before);
submit([0,1]);
assert.equal(brain.ask(q),'в машине');
const saved=brain.net.weights.slice();
const prev=brain.p[0];
brain.feedback(0,false);
assert.equal(brain.p[0],.92*prev);
assert.deepEqual(brain.net.weights,saved);
for(const layout of ['real','shuffle','random']){
  const code=encoder(layout,2203)('синий зонт анны');
  assert.equal(new Set(code).size,64);
  assert(code.every(id=>id<3715));
}
assert.equal(runs.length,8);
for(const r of runs){
  const s=generate(r.seed,r.drift);
  assert.equal(digest(s),r.hash);
  assert.equal(new Set(s.keys).size,1024);
  assert.equal(new Set(s.questions.map(q=>q.i)).size,1024);
  let reliability=s.history.map(n=>(n+1)/82);
  for(const [b,block] of s.blocks.entries()){
    if(b>=2)for(const {author,good} of s.blocks[b-2].audits)
      reliability[author]=.92*reliability[author]+.08*Number(good);
    assert.deepEqual(reliability,r.models.adaptive.track[b]);
    assert.equal(block.audits.length,15);
    assert.equal(block.discussions.filter(({i})=>s.truth[i]!==s.old[i]).length,16);
    for(const {messages} of block.discussions)assert.equal(new Set(messages.map(m=>m.author)).size,5);
  }
  for(const m of Object.values(r.models)){
    assert.equal(m.feedback,450);
    assert.equal(m.groups.late.total,768);
    assert.equal(m.groups.late.correct,m.groups.changed.correct+m.groups.stable.correct);
    assert.equal(m.groups.late.correct,m.groups.newAsk.correct+m.groups.ask.correct);
    assert.equal(m.groups.all.correct,m.groups.window0.correct+m.groups.late.correct);
  }
  if(r.drift){
    const fixed=generate(r.seed,false);
    assert.deepEqual(s.blocks.slice(0,8),fixed.blocks.slice(0,8));
    assert.deepEqual(s.questions,fixed.questions);
    assert.deepEqual(s.truth,fixed.truth);
  }
}
// Deleting the scorer's answers and all reference metadata must preserve decisions.
const s=generate(2203,true);
const stripped={
  initial:s.initial.map(({text})=>({text})),
  blocks:s.blocks.map(({audits,discussions})=>({audits,discussions:discussions.map(({messages})=>({
    messages:messages.map(({author,text})=>({author,text}))}))})),
  questions:s.questions,truth:[],old:[]
};
const replay=experiment(stripped,new Brain(reader,enc,s.history));
assert.equal(replay.hash,runs[0].models.adaptive.hash);
assert.equal(summary(runs,true).adaptive.late.correct,2662);
assert.deepEqual(transfer(),require('./transfer.json'));
const html=fs.readFileSync('brain.html','utf8');
for(const file of ['reader.json','results.json'])assert(html.includes(fs.readFileSync(file,'utf8').trim()));
new Function(html.split('<script>')[1].split('</script>')[0]);
console.log('OK: PyTorch parity, feedback isolation, eight streams, answer-free replay, language transfer and bundle');

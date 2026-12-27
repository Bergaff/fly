'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {Store,kinds,decide,oneEdit}=require('./recall');
const {Dialogue,doubled}=require('./dialogue');
const {generate,test,calibration,follow,noisy}=require('./stream');
const {digest}=require('./run');
const {pooled}=require('./stats');
const limits=require('./limits.json');
const report=require('./results.json'),extra=require('./followup.json');
assert.equal(report.thresholdHash,digest(limits));
const keys=new Set(),words=[new Set(),new Set()];
for(const seed of [...calibration,...test,...follow]){
  const data=generate(seed);
  assert.equal(data.queries.length,12*256);
  assert.equal(data.initial.length,1024);
  assert.equal(data.edits.length,256);
  const own=new Set();
  for(const text of data.initial){
    const key=text.split(' лежит ')[0];
    assert(!keys.has(key));keys.add(key);own.add(key);
    words[+!calibration.includes(seed)].add(key.split(' ')[1]);
  }
  for(const {answer,text,group} of data.queries){
    if(answer.key)assert(own.has(answer.key));
    if(['owner','color','novel'].includes(group))assert(!own.has(text.slice(4,-1)));
  }
  if(calibration.includes(seed))continue;
  const r=(test.includes(seed)?report:extra).runs.find(t=>t.seed===seed);
  assert.equal(r.hash,digest(data));
  for(const m of Object.values(r.models)){
    assert.equal(m.records,1024);assert(m.bytes<=1024*1024);
    if(m.writes)assert.deepEqual(m.writes,{written:1024,edited:256,invalid:0});
    for(const g of Object.values(m.groups)){
      assert.equal(g.total,256);
      assert.equal(g.answer+g.clarify+g.invalid+g.unknown+(g.confirm||0),g.total);
      assert(g.correct<=g.total&&g.answer>=g.wrong);
      if(g.confirm)assert.equal(g.confirm,g.yes+g.no);
    }
    for(const g of ['owner','color'])assert.equal(m.groups[g].answer,0);
  }
}
assert.equal(keys.size,10240);
assert([...words[0]].every(w=>!words[1].has(w)));
for(const name of ['edit','grams','real','shuffle','random']){
  const t=pooled(report.runs,name,noisy);
  assert.equal(t.total,3072);
}
assert.equal(pooled(report.runs,'real',noisy).correct,601);
assert.equal(pooled(extra.runs,'dialogue',['typo']).confirm,768);
assert.equal(pooled(extra.runs,'dialogue',['novel']).wrong,0);
assert.deepEqual(report.load,{initial:32768,edits:8192,parsed:32768,correct:32768,records:32768,bytes:609144});
for(const w of ['зонт','зот','зоннт','зонд','знот'])assert(oneEdit(w,'зонт'));
assert(!oneEdit('зонт','зондик'));
assert(doubled('зоннт','зонт')&&!doubled('зонд','зонт'));
assert.equal(decide({ties:2,score:1,exact:true,choices:[]}).status,'clarify');
const db=new Dialogue(4201);
assert.equal(db.ask('Куда положили её зонт?').status,'clarify');
assert.equal(db.write('Синий зонт Анны лежит в шкафу.').status,'written');
for(const q of ['Где зонт Анны?','Где синий зоннт Анны?','Куда положили её зонт?'])
  assert.equal(db.ask(q).value,'в шкафу');
for(const q of ['Где красный зонт Анны?','Где синий зонт Марии?'])
  assert.equal(db.ask(q).status,'unknown');
assert.equal(db.ask('Куда положили её зонт?').status,'clarify');
assert.equal(db.ask('Анны').value,'в шкафу');
assert.equal(db.ask('Куда положили его зонт?').status,'clarify');
assert.equal(db.ask('Где синий зонд Анны?').status,'confirm');
assert.equal(db.ask('нет').status,'unknown');
assert.equal(db.ask('Где синий зонд Анны?').status,'confirm');
db.write('Синий зонт Анны теперь в саду.');
assert.notEqual(db.ask('да').status,'answer');
assert.equal(db.count,1);
db.write('Зелёный зонт Анны лежит в саду.');
assert.equal(db.ask('Где зонт Анны?').status,'clarify');
assert.equal(db.ask('синий').key,'синий зонт анны');
db.write('Синий зонт Марии лежит в машине.');
assert.equal(db.ask('Где синий зонт Марии?').value,'в машине');
assert.equal(db.ask('Где синий зонт?').reason,'уточните владельца');
assert.equal(db.ask('Анны').value,'в саду');
for(const k of kinds){
  const store=new Store(k,4201,limits[k]);
  store.write('Синий зонт Анны лежит в шкафу.');
  assert.equal(store.ask('Где синий зонт Марии?').status,'unknown');
  assert.equal(store.ask('Где красный зонт Анны?').status,'unknown');
  assert.equal(store.write('Где синий зонт Анны?').status,'invalid');
  assert.equal(store.count,1);
}
const html=fs.readFileSync('brain.html','utf8');
new Function(html.split('<script>')[1].split('</script>')[0]);
assert(html.includes(JSON.stringify(report.runs[0].models.real.groups)));
assert(html.includes(JSON.stringify(extra.runs[1].models.dialogue.groups)));
console.log('OK: 10,240 distinct facts, disjoint object sets, query counts, context, corrections, ambiguity, browser bundle');

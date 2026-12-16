'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {random32,topology}=require('../fly-memory/topology');
const graph=require('../fly-memory/graph.json');
const {dataset}=require('./run');
const {grams,threshold,methods,Bank,Sparse,rank}=require('./recall');
const {russian,typo,missing,cut}=require('./data');

test('disjoint keys, 256 changed probes, one real substitution',()=>{
  for(const seed of [211,307,401]) {
    const d=dataset(russian(),'ru',seed);
    assert.equal(new Set([...d.keys,...d.tune,...d.unknown]).size,7168);
    assert.equal(new Set(d.current).size,4096);
    assert.equal(d.queries.filter(q=>d.labels[q.i]!==d.current[q.i]).length,256);
    for(const q of d.queries) {
      assert.equal(q.clean.length,q.typo.length);
      assert.equal([...q.clean].filter((c,i)=>c!==q.typo[i]).length,1);
      assert.equal(q.missing.split(' ').length,2);
      assert.equal(q.cut,q.clean.slice(0,Math.floor(q.clean.length*.75)).trim());
    }
  }
  assert.notEqual(typo('one two three','en',random32(9)),'one two three');
  assert.equal(missing('синий зонт анны'),missing('алый зонт анны'));
  assert.equal(cut('абвг деж'),'абвг д');
});
test('ties rejected and false answer bound holds on calibration only',()=>{
  assert.equal(rank([.6,.6,.4]).id,-1);
  assert.equal(rank([0,0]).id,-1);
  const x=Array.from({length:1024},(_,i)=>i/1024);
  assert.equal(x.filter(v=>v>threshold(x)).length,10);
  assert.equal(threshold([.5,.5,.5]),.5);
});
test('sparse index equals direct cosine, no guessing identical bags of words',()=>{
  const idx=new Sparse();
  const inputs=['мой кот','моя собака','другой кот'];
  inputs.forEach(t=>idx.add(grams(t)));
  const g=grams('мой кт');
  const scores=inputs.map(grams).map(a=>a.filter(x=>g.includes(x)).length/Math.sqrt(a.length*g.length));
  const result=idx.query(g);
  assert.equal(result.id,rank(scores).id);
  assert(Math.abs(result.best-Math.max(...scores))<1e-10);
  idx.add(grams('кот мой'));
  assert.equal(idx.query(grams('мой кот')).id,-1);
});
test('all methods read replacement and preserve other values',()=>{
  const b=new Bank(topology(graph),topology(graph,211),211,4);
  b.add('мой рыжий кот','Барсик');
  b.add('другой питомец','Бобик');
  const code=b.codes('мой рыжий кт');
  assert.equal(new Set(code.fly).size,64);
  assert.deepEqual(code.fly,b.codes('Мой   рыжий кт').fly);
  assert.throws(()=>b.add(' МОЙ Рыжий КОТ','дубль'));
  assert.throws(()=>b.query('   '));
  const replaced=b.replace('мой рыжий кот','Марсик');
  for(const m of methods) {
    assert(replaced[m]);assert.equal(b.query('мой рыжий кот')[m].value,'Марсик');
    assert.equal(b.query('другой питомец')[m].value,'Бобик');
    assert(!b.replace('строго другой текст','пусто')[m]);
  }
});
test('saved run coverage and accounting',()=>{
  const d=require('./results.json');
  assert.equal(d.runs.length,6);
  assert.equal(new Set(d.runs.map(r=>r.lang+r.seed)).size,6);
  assert.equal(new Set(d.runs.map(r=>r.splitHash)).size,6);
  for(const r of d.runs) for(const m of methods) {
    assert(r.tuneFalse[m]<=10);
    assert(r.falsePos[m]<=d.novel);
    for(const kind of ['clean','typo','cut','missing']) {
      const s=r.tests[kind][m];
      assert.equal(s.n,1024);assert.equal(s.edited,256);
      assert.equal(s.correct+s.wrong+s.refused,s.n);
      assert(s.correct<=s.unfilteredCorrect);
      assert(s.editedCorrect+s.stale<=s.edited);
      assert(s.uniqueCorrect<=s.unique);
    }
  }
});

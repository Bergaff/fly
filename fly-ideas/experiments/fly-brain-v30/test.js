'use strict';
const assert=require('node:assert/strict');
const {hash,manifest}=require('./inputs'),api=require('./memory'),Book=require('./notebook');
const {encode,unpack}=require('./compact'),{selected}=require('./selection.json');
const {corpus,schedule}=require('./task'),results=require('./results.json');
assert.deepEqual(manifest(),require('./manifest.json'));
assert.equal(hash(JSON.stringify(results)+'\n'),'ab537551cf68043aadbaa6531578f174248b69d2de3e2acc3d5dd12e8f5c4328');
assert.deepEqual(require('./analyze').analyze(results),require('./analysis.json'));
assert.deepEqual(require('./compact-stats').summarize(results,require('./compact.json')),require('./compact-summary.json'));
const b=new Book(),empty=b.bytes;
const key='Где лежит запасной ключ от дачи?',alias='Как попасть на дачу?',value='В столе';
assert.equal(b.query(key).reason,'empty');
b.remember(key,value,[alias]);
b.remember('Где лежит запасной ключ от дома?','В коробке');
assert.equal(b.query('Где запасной ключ от дачи?').answer,value);
assert.equal(b.query('Где лежит запасной ключ?').reason,'ambiguous');
assert.equal(b.query('Где хранится паспорт?').reason,'low');
assert.throws(()=>b.remember(alias,'x'));
assert.throws(()=>b.remember('!','x'));
assert.throws(()=>b.remember('Пример','x',['Пример!']));
assert.throws(()=>b.replace(key,'Где лежит запасной ключ от дома?','x'));
assert.equal(b.query(alias).answer,value);
b.replace(key,key,'У соседей');
for(const q of [alias,key])for(const method of ['text','hybrid'])assert.equal(b.query(q,method).answer,'У соседей');
const c=new Book(b.exportJSON());
assert.equal(c.bytes,b.bytes);
assert.throws(()=>c.merge(b.exportJSON()));
assert.throws(()=>c.merge('{'));
assert.throws(()=>c.merge(JSON.stringify({format:'flybrain-notebook-v1',records:[{key:'Проверка',value:'123'},null]})));
assert.equal(c.exportJSON(),b.exportJSON());
for(const r of c.entries())c.forget(r.key);
assert.equal(c.bytes,empty);
assert.equal(c.query(alias).answer,null);
const full=new Book();
assert.throws(()=>{for(let i=0;i<100;i++)full.remember('Вопрос '+i,'а'.repeat(4000));},/Память заполнена/);
assert(full.size>0&&full.bytes<=api.budget);
const seed=310001,db=corpus('test','notes'),s=schedule('test','notes',seed);
for(const m of ['text','hybrid']){
  const lib=new Book(),model=api.create(m,seed,selected[m]);
  for(let i=0;i<16;i++){
    model.write(db.keys[i],i);lib.remember(db.keys[i],String(i));
  }
  for(const arr of [db.keys,s.typo,db.alt,db.unknown])for(const q of arr.slice(0,8)){
    const answer=api.decision(model.read(q),selected[m]);
    assert.equal(lib.query(q,m).answer,answer<0?null:String(answer));
  }
}
for(const k of db.keys.slice(0,20)){
  const q=api.normalize(k),a=encode(q,seed),v=api.encode('vector',q,seed);
  assert.equal(a.bytes.byteLength,256);
  assert.equal(a.len,v.len);
  for(const key of db.alt.slice(0,5)){
    const x=api.encode('vector',api.normalize(key),seed);
    let dot=0;
    for(let i=0;i<512;i++)if(x.v[i])dot+=x.v[i]*unpack(a.bytes,i);
    assert.equal(dot/(x.len*a.len||1),api.similarity('vector',v,x));
  }
}
console.log('OK');

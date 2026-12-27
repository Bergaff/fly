'use strict';
const assert=require('node:assert/strict');
const lists=require('./lists.json'),base=require('../fly-brain-v8/task');
const {random32}=require('../fly-memory/topology');
const {hash}=require('../fly-brain-v8/run');
const generate=require('./generator');
const task=d=>generate(base,random32,lists[d]);
function make(d,i){
  const seed=base.seeds[i],stream=100000000+10000000*d+1000000*i;
  const {scenarios,external}=task(d);
  const main=Object.fromEntries(external.map(c=>[c,scenarios(stream,c)]));
  const joint=scenarios(stream,'typo50',1);
  function inputs(index,ps){
    const key=stream+900000+index*100000;
    return {history:key+102400,mask:key+71000,noise:ps.map(p=>p.noiseSeed)};
  }
  const record={d,seed,stream,main:inputs(0,main.clean),joint:inputs(1,joint),
    hashes:Object.fromEntries([...Object.entries(main),['joint',joint]].map(([k,v])=>[k,hash(v)]))};
  return {record,main,joint};
}
function manifest(){
  const streams=lists.flatMap((_,d)=>base.seeds.map((_,i)=>make(d,i).record));
  const seeds=streams.flatMap(r=>[r.main,r.joint].flatMap(x=>[x.history,x.mask,...x.noise]));
  assert.equal(new Set(seeds).size,seeds.length);
  assert.equal(new Set(lists.flat()).size,24);
  for(const words of lists){
    assert.equal(words.length,8);
    const deletes=s=>Array.from(s,(_,i)=>s.slice(0,i)+s.slice(i+1));
    assert.ok(words.some(a=>words.some(b=>a!==b&&(deletes(a).includes(b)||
      a.length===b.length&&[...a].filter((ch,j)=>ch!==b[j]).length===1))));
  }
  return {lists,streams};
}
function bank(d,i){
  const data=make(d,i),frozen=require('./manifest.json');
  assert.deepEqual(lists,frozen.lists);
  assert.deepEqual(data.record,frozen.streams[d*6+i]);
  return data;
}
if(require.main===module)console.log(JSON.stringify(manifest(),null,2));
module.exports={task,make,bank,manifest,lists};

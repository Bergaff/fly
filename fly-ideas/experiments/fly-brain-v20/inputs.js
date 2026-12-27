'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),api=require('./study');
const {random32}=require('../fly-memory/topology');
const hash=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const digestFile=f=>hash(fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n'));
const data=Object.fromEntries(Object.entries(require('./data.json')).map(([k,v])=>[k,api.dataset(k,v)]));
function inspect(data){
  const n=data.n;
  assert.equal(new Set(data.codes).size,data.codes.length);
  for(const x of data.raw)assert.ok(x.length===n&&Math.abs(x.reduce((s,v)=>s+v*v,0)-1)<1e-10);
  const a=new Set(data.pool.flat());
  for(const ids of Object.values(data.tests)){
    assert.equal(ids.length,data.C*128);
    for(const id of ids){assert(!a.has(id));a.add(id);}
  }
}
function controls(d,s){
  const r=random32(s.key+18);
  return {labels:s.mixed.map(block=>block.map(()=>Math.floor(d.C*r()))),
    signs:s.before.map(block=>block.map(()=>r()<1/3?1:-1))};
}
function degrees(g){
  const hist=Array(274).fill(0);
  for(const e of g.edges)hist[e]++;
  return hist;
}
function spec(seed){
  const ref=api.graph('real',seed),graphs={},streams={};
  for(const t of api.types){
    const g=api.graph(t,seed);
    assert.deepEqual(g.ptr,ref.ptr);
    if(t!=='random')assert.deepEqual(degrees(g),degrees(ref));
    let common=0;
    for(let i=0;i<3715;i++){
      const lo=g.ptr[i],hi=g.ptr[i+1];
      for(let j=lo;j<hi;j++){
        assert.equal(g.edges[j]<139,i<1853);
        if(j>lo)assert(g.edges[j]>g.edges[j-1]);
        common+=+ref.edges.subarray(lo,hi).includes(g.edges[j]);
      }
    }
    graphs[t]={digest:hash([...g.edges]),common};
  }
  for(const [name,d] of Object.entries(data)){
    const s=api.schedule(d,seed),pool=new Set(d.pool.flat());
    const inputs=[...s.before,...s.after].flat().map(x=>x.id);
    assert.equal(new Set(inputs).size,inputs.length);
    assert(inputs.every(x=>pool.has(x)));
    assert.deepEqual(s.mixed.flat().sort(),[...s.first,...s.second].flat().sort());
    assert.equal(s.changed.length,d.C/2);
    assert.equal(s.switched.filter((v,j)=>v!==s.initial[j]).length,d.C/2);
    streams[name]={matrix:hash([...api.matrix(d.n,seed)]),schedule:hash(s),control:hash(controls(d,s))};
  }
  return {seed,graphs,streams};
}
function manifest(){
  for(const d of Object.values(data))inspect(d);
  return {files:Object.fromEntries(['data.json','../fly-memory/graph.json','../fly-memory/topology.js','study.js','inputs.js','run.js'].map(f=>[f,digestFile(f)])),runs:api.seeds.map(spec)};
}
if(require.main===module)console.log(JSON.stringify(manifest(),null,2));
module.exports={hash,data,controls,manifest,spec,inspect,digestFile};

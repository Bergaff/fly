'use strict';
const fs=require('node:fs');
const {random32,topology}=require('./topology');
const {K,Encoder,Memory,DenseMemory}=require('./memory');
const graph=require('./graph.json');
const stress=process.argv.includes("--stress");
const N=100000, V=stress?256:7000, edits=10000, unknown=10000;

function workload(seed,n=N,count=edits) {
  const rand=random32(seed+10019);
  const old=Uint16Array.from({length:n},()=>Math.floor(rand()*V));
  const indices=Uint32Array.from({length:n},(_,i)=>i);
  const target=old.slice();
  for(let i=0;i<count;i++) {
    const j=i+Math.floor(rand()*(n-i));
    [indices[i],indices[j]]=[indices[j],indices[i]];
    const k=indices[i];
    target[k]=(old[k]+1+Math.floor(rand()*(V-1)))%V;
  }
  return {old,target,changed:indices.slice(0,count)};
}

function run(kind,seed,n=N,count=edits,empty=unknown) {
  const {old,target,changed}=workload(seed,n,count);
  const exact=kind==='dictionary';
  const g=topology(graph,kind==='shuffle'?seed:null);
  const encoder=new Encoder(g,seed,kind==='uniform');
  const model=exact?new Map():stress?new DenseMemory(encoder.n,V):new Memory(encoder.n,V);
  const key=i=>'item-'+i;
  // Cached codes belong to the evaluator. Neither the keys nor the answers
  // are passed to the associative memory on retrieval.
  const t0=performance.now();
  const codes=Array.from({length:n+empty},(_,i)=>exact?key(i):encoder.encode(key(i)));
  const t1=performance.now();
  const write=(i,v,replace)=>exact?model.set(codes[i],v):model.write(codes[i],v,replace);
  const read=i=>exact?(model.get(codes[i])??-1):model.read(codes[i]).value;
  for(let i=0;i<n;i++) write(i,old[i],false);
  const t2=performance.now();
  let before=0,missBefore=0;
  for(let i=0;i<n;i++) {
    const got=read(i);
    before+=got===old[i]; missBefore+=got===-1;
  }
  const t3=performance.now();
  for(const i of changed) write(i,target[i],true);
  const t4=performance.now();
  let replaced=0,kept=0,stale=0,missAfter=0,falseAlarm=0;
  for(let i=0;i<n;i++) {
    const got=read(i);
    if(target[i]===old[i]) kept+=got===target[i];
    else {replaced+=got===target[i]; stale+=got===old[i];}
    missAfter+=got===-1;
  }
  for(let i=n;i<n+empty;i++) falseAlarm+=read(i)!==-1;
  const t5=performance.now();
  return {kind,seed,n,count,empty,before,missBefore,replaced,kept,after:replaced+kept,
    stale,missAfter,falseAlarm,nonzero:exact?model.size:model.rows.reduce((a,r)=>a+(stress?r.reduce((b,c)=>b+(c>0),0):r.size),0),
    sharedEdges:exact||kind==='uniform'?null:g.common,swaps:g.swaps,
    ms:{encode:t1-t0,insert:t2-t1,query:t3-t2,update:t4-t3,final:t5-t4}};
}

function cat(seed) {
  const g=topology(graph),encoder=new Encoder(g,seed),m=new Memory(encoder.n);
  const key='мой кот',labels=['Барсик','Марсик'];
  m.write(encoder.encode(key),0);
  for(let i=0;i<1000;i++) m.write(encoder.encode('item-'+i),i+2);
  const before=m.read(encoder.encode(key));
  m.write(encoder.encode(key),1,true);
  const after=m.read(encoder.encode(key));
  return {seed,before:labels[before.value]??null,after:labels[after.value]??null};
}

if(require.main===module) {
  const folder=process.argv[2];
  fs.mkdirSync(folder,{recursive:true});
  const result={node:process.version,K,V,runs:[],cat:[]};
  const kinds=['fly','shuffle','uniform','dictionary'];
  for(const [j,seed] of (stress?[131,149,199]:[17,43,91]).entries()) {
    for(let i=0;i<4;i++) {
      const kind=kinds[(i+j)%4],path=folder+'/'+kind+'-'+seed+'.json';
      let row;
      if(fs.existsSync(path)) row=JSON.parse(fs.readFileSync(path,'utf8'));
      else {
        row=run(kind,seed);
        fs.writeFileSync(path+'.tmp',JSON.stringify(row));
        fs.renameSync(path+'.tmp',path);
      }
      result.runs.push(row);
      console.log(JSON.stringify(row));
    }
    if(!stress) result.cat.push(cat(seed));
  }
  fs.writeFileSync(folder+(stress?'/stress.json':'/memory.json'),JSON.stringify(result,null,2)+'\n');
}
module.exports={workload,run,cat};

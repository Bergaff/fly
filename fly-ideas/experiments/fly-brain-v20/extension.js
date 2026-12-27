'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const api=require('./study'),{random32}=require('../fly-memory/topology');
const {hash,digestFile}=require('./inputs');
const {createHash}=require('node:crypto');
const seeds=Array.from({length:24},(_,i)=>31000001+i*17011);
const methods=['raw','dense','real64','swap64','free64'];
function buildData(){
  const data={};
  for(const [t,test] of Object.entries(require('./reserve.json'))){
    const source=require('./data.json')[t];
    const seen=new Set(Object.values(source).flat(2).map(row=>row[3]));
    for(const row of Object.values(test).flat(2)){assert(!seen.has(row[3]));seen.add(row[3]);}
    data[t]=api.dataset(t,{pool:source.pool,...test});
  }
  return data;
}
function schedule(d,seed){
  const key=seed+(d.type==='gas'?7000000:0);
  const r=random32(key+11),policy=random32(key+12),ties=random32(key+13);
  function shuffled(order){
    const a=order.slice();
    for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
    return a;
  }
  const active=shuffled(d.pool.map((_,i)=>i)).slice(0,d.C-d.C%3);
  const changed=active.slice(0,3),initial=Array(d.C).fill(-1);
  for(let i=0;i<active.length;i+=3)shuffled([0,1,2]).forEach((a,j)=>initial[active[i+j]]=a);
  const shift=1+Math.floor(2*r());
  const switched=initial.map((a,c)=>changed.includes(c)?(a+shift)%3:a);
  const stream=d.pool.map(shuffled);
  function block(classes,offset){
    return Array.from({length:32},(_,i)=>shuffled(classes).map(c=>({
      id:stream[c][offset+i],explore:policy()<.2,draw:policy(),tie:policy()
    })));
  }
  const before=block(active,0),after=block(changed,32);
  for(const [classes,map] of [[active,initial],[changed,switched],[active,switched]]){
    for(let a=0;a<3;a++)assert.equal(classes.filter(c=>map[c]===a).length,classes.length/3);
  }
  const streamIds=[...before,...after].flat().map(x=>x.id);
  assert.equal(new Set(streamIds).size,streamIds.length);
  return {seed,active,changed,initial,switched,before,after,tie:d.raw.map(()=>ties())};
}
function free(seed){
  const r=random32(seed+490);
  const ptr=Uint16Array.from({length:3716},(_,i)=>i*6),edges=new Uint16Array(3715*6);
  for(let i=0;i<3715;i++){
    const v=new Set();
    while(v.size<6)v.add(Math.floor(274*r()));
    edges.set([...v].sort((a,b)=>a-b),i*6);
  }
  return {ptr,edges};
}
function dense(x,g){
  let len=0;
  const z=new Float64Array(3715);
  for(let i=0;i<3715;i++){
    for(let e=g.ptr[i];e<g.ptr[i+1];e++)z[i]+=x[g.edges[e]];
    z[i]/=Math.sqrt(g.ptr[i+1]-g.ptr[i]);len+=z[i]*z[i];
  }
  for(let i=0;i<3715;i++)z[i]/=Math.sqrt(len);
  return z;
}
function trial(d,s,m){
  const {seed}=s;
  const mat=api.matrix(d.n,seed);
  const g=m==='free64'?free(seed):api.graph(m==='swap64'?'swap':'real',seed);
  const net=api.learner(m==='dense'?'raw':m==='free64'?'real64':m,m==='dense'?3715:d.n,3);
  const cache=[];
  function input(id){
    if(m==='raw')return d.raw[id];
    if(!cache[id]){
      const x=api.lift(d.raw[id],mat);
      cache[id]=m==='dense'?dense(x,g):api.project(x,g,64);
    }
    return cache[id];
  }
  const digest=createHash('sha256'),out={};
  for(const name in d.tests)out[name]={};
  function examine(label,actions){
    for(const [t,ids] of Object.entries(d.tests)){
      let yes=0,no=0,stale=0,ny=0,nn=0;
      const answers=[];
      for(const id of ids){
        const c=d.labels[id];
        if(!s.active.includes(c))continue;
        const a=net.predict(input(id),s.tie[id]);answers.push(a);
        if(s.changed.includes(c)){
          ny++;yes+=+(a===actions[c]);
          if(label!=='before')stale+=+(a===s.initial[c]);
        }else{nn++;no+=+(a===actions[c]);}
      }
      digest.update(Uint8Array.from(answers));
      out[t][label]={changed:yes,keep:no,stale,ny,nn};
    }
  }
  for(const phase of ['before','after']){
    const actions=phase==='before'?s.initial:s.switched;
    for(const [i,block] of s[phase].entries()){
      const choices=[];
      for(const {id,explore,tie,draw} of block){
        const x=input(id),a=explore?Math.floor(draw*3):net.predict(x,tie);
        const r=a===actions[d.labels[id]]?1:-1;
        net.reward(x,a,r);choices.push(2*a+Number(r>0));
      }
      digest.update(Uint8Array.from(choices));
      if(phase==='before'&&i===31)examine('before',actions);
      if(phase==='after'&&[1,4,16,32].includes(i+1))examine('after'+(i+1),actions);
    }
  }
  return {out,hash:digest.digest('hex')};
}
function manifest(data){
  return {files:Object.fromEntries(['extension.js','reserve.json','study.js','data.json','../fly-memory/graph.json','../fly-memory/topology.js'].map(f=>[f,digestFile(f)])),
    runs:seeds.map(seed=>({seed,free:hash([...free(seed).edges]),swap:hash([...api.graph('swap',seed).edges]),
      tasks:Object.fromEntries(Object.entries(data).map(([k,d])=>[k,hash(schedule(d,seed))]))}))};
}
function execute(folder){
  const data=buildData(),frozen=require('./reserve-inputs.json');
  assert.deepEqual(manifest(data),frozen);
  const inputs=hash(frozen);
  if(folder)fs.mkdirSync(folder,{recursive:true});
  const runs=seeds.map((seed,i)=>{
    const file=folder&&path.join(folder,'extra-'+seed+'.json');
    let row;
    if(file&&fs.existsSync(file)){
      const saved=JSON.parse(fs.readFileSync(file,'utf8'));
      assert.equal(saved.inputs,inputs);assert.equal(saved.sha,hash(saved.row));row=saved.row;
    }else{
      row={seed,tasks:{}};
      for(const [k,d] of Object.entries(data)){
        const s=schedule(d,seed);
        row.tasks[k]=Object.fromEntries(methods.map(m=>[m,trial(d,s,m)]));
      }
      if(file){
        const tmp=file+'.'+process.pid+'.tmp';
        fs.writeFileSync(tmp,JSON.stringify({inputs,sha:hash(row),row}),{flag:'wx'});
        fs.renameSync(tmp,file);
      }
    }
    assert.equal(row.seed,seed);console.error(i+1,'/',seeds.length,seed,'OK');
    return row;
  });
  return {inputs,runs};
}
if(require.main===module)console.log(process.argv[2]==='--inputs'?JSON.stringify(manifest(buildData()),null,2):JSON.stringify(execute(process.argv[2])));
module.exports={methods,seeds,buildData,schedule,trial,execute,dense,free,manifest};

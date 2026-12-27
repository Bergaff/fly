'use strict';
const {createHash}=require('node:crypto');
const {Store,kinds,reader}=require('./recall');
const {generate,test}=require('./stream');
const limits=require('./limits.json');
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function run(data,kind,seed){
  const db=new Store(kind,seed,limits[kind]);
  const writes={written:0,edited:0,invalid:0};
  for(const text of [...data.initial,...data.edits])writes[db.write(text).status]++;
  const groups={},errors={};
  for(const {text,context,answer,group} of data.queries){
    db.context=null;
    if(context)db.ask(context);
    const r=db.ask(text);
    const t=groups[group]??={total:0,correct:0,wrong:0,answer:0,clarify:0,unknown:0,invalid:0};
    t.total++;t[r.status]++;
    const ok=r.status===answer.status&&(r.status!=='answer'||(r.key===answer.key&&r.value===answer.value));
    t.correct+=+ok;
    t.wrong+=+(r.status==='answer'&&!ok);
    if(!ok&&!errors[group])errors[group]={text,context,expected:answer,received:r};
  }
  return {bytes:db.bytes,records:db.count,writes,groups,errors};
}
function load(){
  const s=require('../fly-brain-v3/stream').stream(3301);
  const {places}=require('../fly-brain/stream');
  const db=new Store('real',3301,limits.real);
  const counts={initial:0,edits:0,parsed:0,correct:0};
  function write(i,edit){
    const value=places[edit?s.truth[i]:s.old[i]];
    const r=db.write(s.keys[i]+(edit?' теперь ':' лежит ')+value+'.');
    if(r.key===s.keys[i]&&r.value===value&&r.status===(edit?'edited':'written'))counts[edit?'edits':'initial']++;
  }
  for(const {start,edits} of s.blocks){
    for(let i=start;i<start+1024;i++)write(i,false);
    for(const i of edits)write(i,true);
  }
  for(const [i,key] of s.keys.entries()){
    const q='Где '+key+'?';
    counts.parsed+=+(reader.parse(q)?.key===key);
    const r=db.ask(q);
    counts.correct+=+(r.key===key&&r.value===places[s.truth[i]]);
  }
  return {...counts,records:db.count,bytes:db.bytes};
}
function main(){
  const runs=[];
  for(const seed of test){
    const data=generate(seed);
    const models=Object.fromEntries(kinds.map(kind=>[kind,run(data,kind,seed)]));
    runs.push({seed,hash:digest(data),models});
    console.error(seed,'done');
  }
  return {node:process.version,thresholdHash:digest(limits),runs,load:load()};
}
if(require.main===module)console.log(JSON.stringify(main(),null,2));
module.exports={main,run,digest};

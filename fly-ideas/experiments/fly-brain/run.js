'use strict';
const crypto=require('node:crypto');
const {Brain,encoder}=require('./brain');
const {Reader}=require('./reader');
const model=require('./reader.json');
const {generate}=require('./stream');
const digest=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const variants={
  adaptive:{}, fixed:{policy:'fixed'}, majority:{policy:'majority'}, plain:{plain:true},
  shuffle:{layout:'shuffle'},random:{layout:'random'},linear:{layout:'linear'},dictionary:{dictionary:true}
};
function parsing(reader,s){
  const stats={};
  function score(group,text,key,value){
    const t=stats[group]??={correct:0,total:0};
    t.total++;
    const p=reader.parse(text);
    if(p&&p.key===key&&p.value===value)t.correct++;
  }
  for(const {text,i} of s.initial)score('initial',text,s.keys[i],s.old[i]);
  for(const {discussions} of s.blocks)for(const {i,messages} of discussions)
    for(const {text,novel,value} of messages)score(novel?'newFact':'fact',text,s.keys[i],value);
  for(const {text,i,novel} of s.questions)score(novel?'newAsk':'ask',text,s.keys[i]);
  return stats;
}
function experiment(s,net){
  for(const {text} of s.initial)net.remember(text);
  const initialWrites=net.writes;
  const track=[];
  let feedback=0,accepted=0;
  for(const [b,{discussions}] of s.blocks.entries()){
    if(b>=2)for(const {author,good} of s.blocks[b-2].audits){
      net.feedback(author,good);
      feedback++;
    }
    track.push(net.p.slice());
    for(const {messages} of discussions){
      const decisions=net.discuss(messages.map(({text,author})=>({text,author})));
      accepted+=Number(decisions.some(d=>d.value!==null));
    }
  }
  // Score once after the complete stream. No feedback during retrieval.
  const groups={},out=[];
  for(const {i,text,novel} of s.questions){
    const answer=net.ask(text),ok=answer===s.truth[i],changed=s.old[i]!==s.truth[i];
    out[i]=answer;
    for(const group of ['all','window'+Math.floor(i/256),...(i<256?[]:['late',
      changed?'changed':'stable',novel?'newAsk':'ask'])]){
      const t=groups[group]??={correct:0,total:0,stale:0,refused:0};
      t.total++;
      t.correct+=+ok;
      t.stale+=+(changed&&answer===s.old[i]);
      t.refused+=+(answer===null);
    }
  }
  return {groups,feedback,accepted,initialWrites,writes:net.writes-initialWrites,track,hash:digest(out)};
}
function main(){
  const reader=new Reader(model),runs=[];
  for(const seed of [2203,2237,2267,2297]){
    const codes={};
    for(const layout of ['real','shuffle','random','linear']){
      const fn=encoder(layout,seed),cache=new Map();
      codes[layout]=key=>{
        if(!cache.has(key))cache.set(key,fn(key));
        return cache.get(key);
      };
    }
    for(const drift of [true,false]){
      const s=generate(seed,drift);
      const row={seed,drift,hash:digest(s),parsing:parsing(reader,s),models:{}};
      for(const [name,opts] of Object.entries(variants)){
        const net=new Brain(reader,codes[opts.layout||'real'],s.history,opts);
        const result=experiment(s,net);
        // Trajectories are shared by all adaptive variants.
        if(name!=='adaptive')delete result.track;
        row.models[name]=result;
      }
      runs.push(row);
      console.error(seed,drift?'drift':'stable','done');
    }
  }
  return {node:process.version,readerHash:digest(model),runs};
}
if(require.main===module)process.stdout.write(JSON.stringify(main())+'\n');
module.exports={main,experiment,parsing,digest,variants};

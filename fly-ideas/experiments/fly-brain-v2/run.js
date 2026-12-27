'use strict';
const {createHash}=require('node:crypto');
const {test,follow}=require('./data');
const {make,query,layouts}=require('./common');
const {PhraseReader}=require('./memory');
const {test:phrases}=require('./language.json');
const thresholds=require('./thresholds.json');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
function measure(t,group,prediction,expected,parsed){
  const u=t[group]??={total:0,correct:0,answers:0,parsed:0};
  u.total++;
  u.parsed+=+parsed;
  u.answers+=+(prediction!==null);
  u.correct+=+(prediction===expected);
}
function experiment(seed,layout,language,extra=false){
  const limits=(extra?require('./limits.json'):thresholds)[layout];
  const {net,bloom,wide,data}=make(seed,layout,limits.score.threshold,extra);
  const groups={known:data.known,...data.unknown};
  const scores={raw:{},gap:{},score:{},bloom:{}};
  if(wide)scores.wide={};
  const questions={};
  for(const [name,keys] of Object.entries(groups)){
    for(const [i,key] of keys.entries()){
      const r=query(net,net.reader,key);
      const target=name==='known'?data.truth[i]:null;
      const outputs={raw:r.raw,gap:r.gap>=limits.gap.threshold?r.raw:null,score:r.answer,
        bloom:r.extracted&&bloom.check(r.extracted)?r.raw:null};
      if(wide)outputs.wide=r.extracted&&wide.check(r.extracted)?r.raw:null;
      for(const [method,answer] of Object.entries(outputs))
        measure(scores[method],name,answer,target,r.parsed);
    }
  }
  if(language){
    const readers={old:new PhraseReader(require('../fly-brain/reader.json')),
      plain:new PhraseReader(require('./plain.json')),full:net.reader};
    if(extra)readers.first=new PhraseReader(require('./reader.json'));
    for(const [readerName,reader] of Object.entries(readers)){
      const byPhrase=questions[readerName]={};
      for(const [name,patterns] of Object.entries(phrases)){
        const counts=byPhrase[name]={};
        for(const [group,keys] of Object.entries(groups)){
          if(group!=='known'&&readerName!=='full')continue;
          for(const [i,key] of keys.entries()){
            const r=query(net,reader,key,patterns[i%patterns.length]);
            measure(counts,group,r.answer,group==='known'?data.truth[i]:null,r.parsed);
          }
        }
      }
    }
  }
  return {seed,layout,digest:hash(data),records:net.trace.count,writes:net.writes,scores,questions};
}
function singleWords(){
  const rows=[];
  for(const name of ['стакан','чемодан','зонт','мяч']){
    for(const pattern of ['где K ?','где спрятан K ?','куда положили K ?']){
      const row={name,pattern};
      for(const id of ['reader','extra']){
        const reader=new PhraseReader(require('./'+id+'.json'));
        const p=reader.parse(pattern.replace('K',name));
        row[id]=p?.key===name&&!p.value;
      }
      rows.push(row);
    }
  }
  return rows;
}
function main(extra=false){
  const runs=[];
  for(const seed of (extra?follow:test)){
    for(const layout of layouts)runs.push(experiment(seed,layout,layout==='real',extra));
    console.error(seed,'done');
  }
  if(extra)return {node:process.version,thresholdHash:hash(require('./limits.json')),runs,
    load:experiment(2711,'real',false,true),single:singleWords()};
  return {node:process.version,thresholdHash:hash(thresholds),runs,load:experiment(2711,'real',false)};
}
if(require.main===module)console.log(JSON.stringify(main(process.argv.includes('--extra'))));
module.exports={hash,experiment};

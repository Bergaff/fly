'use strict';
const {Store,decide}=require('./recall');
const {generate,calibration,noisy}=require('./stream');
function fit(kind){
  const cases=[];
  for(const seed of calibration){
    const {initial,edits,queries}=generate(seed);
    const db=new Store(kind,seed);
    for(const text of [...initial,...edits])db.write(text);
    for(const {group,text,answer} of queries){
      if(!noisy.includes(group)&&group!=='novel')continue;
      db.context=null;
      cases.push({hit:db.probe(text),answer,group});
    }
  }
  const grid=[];
  for(let step=0;step<=20;step++)for(const gap of [0,.05,.1,.2]){
    const row={threshold:step/20,gap,right:0,wrong:0,falseAnswers:0};
    for(const {hit,answer,group} of cases){
      const r=decide(hit,row);
      if(r.status!=='answer')continue;
      if(group==='novel')row.falseAnswers++;
      else if(r.key===answer.key&&r.value===answer.value)row.right++;
      else row.wrong++;
    }
    if(row.falseAnswers<=.01*512)grid.push(row);
  }
  if(!grid.length)throw Error('No safe threshold');
  return grid.sort((a,b)=>b.right-a.right||a.wrong-b.wrong||b.threshold-a.threshold||b.gap-a.gap)[0];
}
function calibrate(){
  return Object.fromEntries(['grams','real','shuffle','random'].map(k=>[k,fit(k)]));
}
if(require.main===module)console.log(JSON.stringify(calibrate(),null,2));
module.exports={calibrate};

'use strict';
const {createHash}=require('node:crypto');
const {pairs,delays,empty}=require('./task');
const {modes,setup,network}=require('./memory');
const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
function truth(p,remove){
  const [a,b,c,d]=p.names;
  return [[a,a],[b,a],[c,a],[c,c],[remove?empty:c,c],[remove?empty:c,c],[d,c],[d,empty],[d,empty]]
    .map(([x,y])=>{
      const row=[empty,empty,empty];
      row[p.target]=x;row[p.other]=y;
      return row;
    });
}
function replay(net,p,remove){
  const events=remove?p.remove:p.hold;
  net.reset();
  let i=0;
  const audit=[];
  const answers=p.ends.map((end,j)=>{
    while(i<end)net.step(events[i++]);
    if(remove&&net.activity&&(j===4||j===5)){
      const x=net.activity(p.target);
      audit.push({mass:x.reduce((a,b)=>a+b,0),trace:net.trace(p.target)});
    }
    return [0,1,2].map(q=>net.read(q));
  });
  return {answers,audit};
}
function score(samples,rows){
  const r={n:samples.length,perfect:0,correct:0,nullN:0,ghost:0,missing:0,wrong:0,refused:0,
    hold:0,delete:0,clearLater:0,returned:0,revived:0,duplicate:0,rewrite:0,restore:0,twice:0,unused:0,
    checkpoints:Array(9).fill(0),byTarget:[0,0,0]};
  samples.forEach((p,i)=>{
    const {target:t,other:u,unused:z,names:[,,c,d]}=p;
    const answers=rows[i].answers;
    const ok=Array(9).fill(true);
    for(const [k,history] of answers.entries()){
      const expected=truth(p,k===1);
      history.forEach((row,j)=>row.forEach((v,q)=>{
        const id=expected[j][q];
        if(id===empty)r.nullN++;
        if(id===v){r.correct++;return;}
        ok[j]=false;
        if(v===-1)r.refused++;
        else if(v===empty)r.missing++;
        else if(id===empty)r.ghost++;
        else r.wrong++;
      }));
    }
    const [guest,removed]=answers;
    r.hold+=+(guest[4][t]===c&&guest[5][t]===c);
    r.delete+=+(removed[4][t]===empty);
    r.clearLater+=+(removed[5][t]===empty);
    r.returned+=+(removed[4][t]===empty&&removed[5][t]===c);
    r.revived+=+(removed[4][t]===empty&&removed[5][t]>=0&&removed[5][t]!==empty);
    r.duplicate+=+(removed[4][u]===c&&removed[5][u]===c);
    r.rewrite+=+(ok[1]&&ok[2]);
    r.restore+=+(removed[6][t]===d);
    r.twice+=+answers.every(h=>h[7][u]===empty&&h[8][u]===empty&&h[8][t]===d);
    r.unused+=+answers.every(h=>h.every(row=>row[z]===empty));
    ok.forEach((v,j)=>r.checkpoints[j]+=+v);
    if(ok.every(Boolean)){r.perfect++;r.byTarget[t]++;}
  });
  return r;
}
function trial(model){
  const {seed}=model,weights=hash(model.weights),cases={},env=setup(model,'novel');
  for(const d of delays){
    const samples=pairs(seed,d),models={};
    for(const mode of modes){
      const net=network(mode,env);
      const rows=samples.map(p=>{
        const a=replay(net,p,false),b=replay(net,p,true);
        return {answers:[a.answers,b.answers],audit:b.audit};
      });
      models[mode]={...score(samples,rows),rows};
    }
    cases[d]={hash:hash(samples),models};
  }
  if(hash(model.weights)!==weights)throw Error('Weights changed');
  console.error(seed,'tested');
  return {seed,weights,cases};
}
if(require.main===module){
  const {runs}=require('./models.json');
  console.log(JSON.stringify({node:process.version,runs:runs.map(trial)}));
}
module.exports={hash,score,trial,replay,truth};

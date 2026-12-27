'use strict';
const assert=require('node:assert/strict');
const {random32}=require('../fly-memory/topology');
const {schedule,domains,seeds}=require('./task');
const {methods,archives,budget}=require('./memory');
const {hash}=require('./inputs');
const {parts}=require('./run');
const avg=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
const aggregate=rows=>Object.fromEntries(Object.keys(rows[0]).map(k=>[k,avg(rows.map(r=>r[k]))]));
const decode=code=>[...code].map(x=>x==='-'?-1:parseInt(x,16));
function metrics(s,r,m){
  const first=s.first.slice().sort((a,b)=>a-b);
  function old(code){
    assert.match(code,/^[0-9a-f-]{160}$/);
    return Object.fromEntries(decode(code).map((a,i)=>[first[i],a]));
  }
  const start=old(r.start),changed=old(r.changed);
  const fraction=(ids,fn)=>100*ids.filter(fn).length/ids.length;
  const initial=fraction(first,i=>start[i]===s.labels[i]);
  const orig=s.stable.filter(i=>start[i]===s.labels[i]);
  function revise(pred){
    return {updated:fraction(s.update,i=>pred[i]===s.revised[i]),
      stale:fraction(s.update,i=>pred[i]===s.labels[i]),
      stable:fraction(s.stable,i=>pred[i]===s.labels[i]),
      lost:fraction(s.stable,i=>start[i]===s.labels[i]&&pred[i]!==s.labels[i]),
      initialRight:orig.length,lostCount:orig.filter(i=>pred[i]!==s.labels[i]).length};
  }
  const immediate=revise(changed);
  const result={initial,immediate:immediate.updated,staleNow:immediate.stale,stableNow:immediate.stable};
  for(const [phase,size] of [['main','base'],['stress','end']]){
    const v=r[phase],p={...revise(decode(v.codes.exact)),...r[size]};
    assert(p.bytes<=budget);
    let refuse=0,wrong=0,known=0,hits=0;
    for(const k of parts){
      const ids=decode(v.codes[k]);
      assert.match(v.codes[k],/^[0-9a-f-]+$/);
      assert.equal(ids.length,{exact:320,typo:320,alt:256,unknown:64}[k]);
      const open=k==='unknown';
      p[k]=100*ids.filter((a,j)=>a===(open?-1:s.revised[j])).length/ids.length;
      if(open){assert.equal(v.falseYes,ids.filter(a=>a>=0).length);continue;}
      known+=ids.length;refuse+=ids.filter(x=>x<0).length;
      wrong+=ids.filter((a,j)=>a>=0&&a!==s.revised[j]).length;
      if(archives.includes(m)){
        assert(v.hits[k]<=ids.filter((a,j)=>a===s.revised[j]).length);
        hits+=v.hits[k];p[k+'Hit']=100*v.hits[k]/ids.length;
      }
    }
    p.falseYes=100-p.unknown;p.refuse=100*refuse/known;p.wrong=100*wrong/known;
    if(archives.includes(m))p.identity=100*hits/known;
    p.score=avg(parts.map(k=>p[k]));
    assert(Math.abs(p.score-v.score*100)<1e-8);
    result[phase]=p;
  }
  return result;
}
function analyze(scores){
  assert.equal(scores.inputs,hash(require('./manifest.json')));
  assert.equal(scores.config,hash(require('./selection.json')));
  const pairs=seeds.test.map(seed=>domains.map(domain=>{
    const row=scores.runs.find(r=>r.seed===seed&&r.domain===domain);
    const s=schedule('test',domain,seed);
    return Object.fromEntries(methods.map(m=>[m,metrics(s,row.rows[m],m)]));
  }));
  function summarize(rows){
    return Object.fromEntries(methods.map(m=>{
      const g=rows.map(r=>r[m]);
      const stages={};
      for(const phase of ['main','stress']){
        const a=aggregate(g.map(x=>x[phase]));
        a.conditionalLoss=a.initialRight?100*a.lostCount/a.initialRight:null;
        stages[phase]=a;
      }
      return [m,{...aggregate(g.map(({main,stress,...rest})=>rest)),...stages}];
    }));
  }
  const overall=summarize(pairs.flat()),news=summarize(pairs.map(r=>r[0])),notes=summarize(pairs.map(r=>r[1]));
  const rng=random32(371570),n=pairs.length;
  const indices=Uint8Array.from({length:10000*n},()=>Math.floor(rng()*n));
  function compare(a,b,phase){
    const sequence=pairs.map(group=>avg(group.map(x=>x[a][phase].score-x[b][phase].score)));
    const boot=new Float64Array(10000);
    for(let i=0;i<10000;i++){
      let total=0;for(let j=0;j<n;j++)total+=sequence[indices[i*n+j]];
      boot[i]=total/n;
    }
    boot.sort();
    const A=overall[a][phase],B=overall[b][phase];
    const d={a,b,mean:avg(sequence),lo:boot[249],hi:boot[9749],sequence,wins:sequence.filter(x=>x>1e-9).length,
      news:news[a][phase].score-news[b][phase].score,notes:notes[a][phase].score-notes[b][phase].score,
      falseYes:A.falseYes-B.falseYes,stale:A.stale-B.stale};
    if(phase==='main')d.pass=d.mean>=2&&d.lo>0&&d.news>0&&d.notes>0&&d.falseYes<=1&&d.stale<=1;
    return d;
  }
  const contrasts=[['hybrid','text'],['real','swap'],['real','free'],['hybrid','vector'],['text','vector'],
    ['index','vector'],['free','linear'],['free','mlp'],['real','linear'],['text','mlp']];
  const main=contrasts.map(([a,b])=>compare(a,b,'main')),stress=contrasts.map(([a,b])=>compare(a,b,'stress'));
  return {overall,news,notes,main,stress,hybrid:main[0].pass,connectome:main[1].pass&&main[2].pass};
}
if(require.main===module)console.log(JSON.stringify(analyze(require('./results.json')),null,2));
module.exports={analyze,metrics};

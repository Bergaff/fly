'use strict';
const assert=require('node:assert/strict');
const {bank,task}=require('./inputs'),{score,truth}=require('../fly-brain-v8/run');
const {preflight}=require('./preflight');
const {analyze,modes}=require('./analyze');
const data=require('./results.json'),cost=require('./performance.json');
const report=require('./analysis.json');
preflight();
const trace=require('./trace').trace();
assert.deepEqual(trace,require('./trace.json'));
const errors=trace.errors.flatMap(r=>r.mistakes);
assert.equal(errors.length,20);
assert(errors.every(x=>x.expected===3&&x.answer===4));
assert.equal(trace.series.full.find(r=>r.answer!==3).tick,35);
assert(trace.series.passive.every(r=>r.answer===3));
assert.deepEqual(analyze(data,cost.reports),report);
let count=0;
function verify(ps,codes){
  const decoded=codes.map(code=>{
    const v=[...code].map(x=>x==='-'?-1:Number(x));
    return {answers:[0,1].map(k=>Array.from({length:9},(_,j)=>v.slice(27*k+j*3,27*k+j*3+3)))};
  });
  const result=score(ps,decoded);
  count+=ps.length*54;
  const {n,perfect,correct,ghost,missing,wrong,refused,revived}=result;
  const names=j=>decoded.filter((r,i)=>{
    const a=r.answers[1][j][ps[i].target];
    return a>=0&&a<8;
  }).length;
  return {n,perfect,correct,ghost,missing,wrong,refused,now:names(4),later:names(5),revived};
}
const totals={main:{all:{}},joint:{}};
function merge(table,m,row){
  const s=table[m]??={};
  for(const [k,v] of Object.entries(row))s[k]=(s[k]||0)+v;
}
for(const [index,r] of data.runs.entries()){
  const {main,joint}=bank(r.d,index%6);
  for(const p of main.clean)for(const [k,stream] of p.streams.entries()){
    const slots=[8,8,8];let cursor=0;
    const expected=truth(p,!!k);
    for(const [j,end] of p.ends.entries()){
      while(cursor<end){
        const [s,a,t,w]=stream[cursor++];
        if(s<2&&(a<2||a===4))slots[t]=w?task(r.d).names.map(n=>n.toLowerCase()).indexOf(w):8;
      }
      assert.deepEqual(slots,expected[j]);
    }
  }
  for(const type of ['main','joint'])for(const [c,out] of Object.entries(r[type])){
    for(const [m,codes] of Object.entries(out)){
      const row=verify(type==='main'?main[c]:joint,codes);
      merge(totals[type][c]??={},m,row);
      if(type==='main'){
        assert.deepEqual(row,report.groups[index].main[c][m]);
        merge(totals.main.all,m,row);
      }
    }
  }
}
for(const k of ['main','joint'])assert.deepEqual(totals[k],report[k]);
for(const [c,pairs] of Object.entries(report.paired))for(const p of pairs){
  const x=report.main[c][p.a],y=report.main[c][p.b];
  assert.equal(p.wins+p.both,x.perfect);assert.equal(p.losses+p.both,y.perfect);
  assert.equal(p.wins+p.losses+p.both+p.neither,x.n);
  for(const group of [p.list,p.seed])assert.equal(group.reduce((a,b)=>a+b),x.perfect-y.perfect);
}
assert.equal(cost.seed,data.runs[0].seed);
const lab=require('./engine')(task(0)),model=require('../fly-brain-v9/run').models[0];
for(const m of modes){
  const codes=data.runs[0].main.typo50[m];
  const sum=[...codes.join('')].reduce((s,c)=>s+(c==='-'?-1:+c),0);
  const env=lab.prepare(model,m);
  for(const n of [3,12,48]){
    const r=cost.reports[m].load[n];
    assert.equal(r.checksum,sum);
    assert.equal(r.ms,r.blocks.slice().sort((a,b)=>a-b)[2]);
    assert.equal(r.total,env.fixed+env.room('typo50').stored*n/3);
  }
  if(['grams','alpn','perm','full'].includes(m)){
    assert.equal(env.room('clean',true).stored-env.room('clean',false).stored,3);
  }
}
assert.equal(count,432*54*(15*6+8*3));
console.log(count,'answers, independent scoring and timing checksums OK');

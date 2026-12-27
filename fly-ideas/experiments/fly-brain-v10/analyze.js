'use strict';
const assert=require('node:assert/strict');
const {hash}=require('../fly-brain-v8/run');
const {ideal,methods,levels}=require('../fly-brain-v9/joint');
const {models}=require('../fly-brain-v9/run');
const {task,bank}=require('./inputs');
const {external}=task(0),modes=Object.keys(require('./engine')(task(0)).modes);
const seeds=models.map(x=>x.seed);
const comparisons=[['perm','grams'],['alpn','grams'],['full','grams'],['alpn','perm'],['alpn','random'],
  ['full','cross'],['full','shuffle'],['full','passive'],['full','alpn'],['edit','grams']];
const empty=()=>({n:0,perfect:0,correct:0,ghost:0,missing:0,wrong:0,refused:0,now:0,later:0,revived:0});
function add(s,code,expected,p){
  assert.match(code,/^[0-8-]{54}$/);
  s.n++;s.perfect+=+(code===expected);
  for(let j=0;j<54;j++){
    const a=code[j],b=expected[j];
    if(a===b)s.correct++;
    else if(a==='-')s.refused++;
    else if(a==='8')s.missing++;
    else if(b==='8')s.ghost++;
    else s.wrong++;
  }
  const now=code[39+p.target],later=code[42+p.target];
  s.now+=+(/[0-7]/.test(now));s.later+=+(/[0-7]/.test(later));
  s.revived+=+(now==='8'&&/[0-7]/.test(later));
}
function compare(rows,a,b){
  const seed=Array(6).fill(0),list=[0,0,0];
  let wins=0,losses=0,both=0,neither=0;
  for(const r of rows){
    const x=r.ok[a],y=r.ok[b];
    wins+=+(x&&!y);losses+=+(!x&&y);both+=+(x&&y);neither+=+(!x&&!y);
    seed[r.i]+=x-y;list[r.d]+=x-y;
  }
  return {a,b,wins,losses,both,neither,delta:wins-losses,seed,list};
}
function analyze(data,cost){
  assert.equal(data.manifest,hash(require('./manifest.json')));
  assert.equal(data.runs.length,18);
  const main={all:{}},joint={},rows=[],extra=[],groups=[];
  const flags=methods.flatMap(m=>[m,m+'Safe']);
  for(const [index,r] of data.runs.entries()){
    const d=Math.floor(index/6),i=index%6,{main:ps,joint:js,record}=bank(d,i);
    assert.equal(r.d,d);assert.equal(r.seed,seeds[i]);assert.equal(r.inputs,hash(record));
    assert.equal(r.weights,hash([models[i].weights,models[i].original]));
    assert.deepEqual(Object.keys(r.main),external);assert.deepEqual(Object.keys(r.joint),levels);
    const group={d,seed:r.seed,main:{}};
    groups.push(group);
    function process(c,input,outputs,keys,target,all){
      assert.deepEqual(Object.keys(outputs),keys);
      for(const m of keys)assert.equal(outputs[m].length,24);
      const scores=target[c]??={};
      const local=all?(group.main[c]={}):null;
      input.forEach((p,k)=>{
        const expected=ideal(p),ok={};
        for(const m of keys){
          const code=outputs[m][k];
          add(scores[m]??=empty(),code,expected,p);
          if(all){
            add(all[m]??=empty(),code,expected,p);
            add(local[m]??=empty(),code,expected,p);
          }else if(c==='clean'&&m.endsWith('Safe'))assert.equal(code,outputs[m.slice(0,-4)][k]);
          ok[m]=code===expected;
        }
        (all?rows:extra).push({i,d,c,k,ok});
      });
    }
    for(const c of external)process(c,ps[c],r.main[c],modes,main,main.all);
    for(const c of levels)process(c,js,r.joint[c],flags,joint);
  }
  const paired=Object.fromEntries(['all',...external].map(c=>[c,comparisons.map(([a,b])=>
    compare(c==='all'?rows:rows.filter(r=>r.c===c),a,b))]));
  const protection=Object.fromEntries(levels.map(c=>[c,methods.map(m=>{
    const current=extra.filter(r=>r.c===c),base=extra.filter(r=>r.c==='clean');
    const flag=compare(current,m+'Safe',m);
    const noise=compare(current.map((r,j)=>({...r,ok:{atLevel:r.ok[m+'Safe'],without:base[j].ok[m+'Safe']}})),'atLevel','without');
    return {flag,noise};
  })]));
  const decisions={};
  for(const [m,controls] of Object.entries({perm:[],alpn:['perm','random'],full:['shuffle','passive','alpn']})){
    const row=paired.all.find(p=>p.a===m&&p.b==='grams');
    const a=cost[m].load,b=cost.grams.load;
    const checks={
      gain:row.delta>=130,allSeeds:row.seed.every(x=>x>0),allLists:row.list.every(x=>x>0),
      ...Object.fromEntries(['wrong','ghost','refused','later'].map(k=>[k,main.all[m][k]<=main.all.grams[k]])),
      time:a[3].ms<=20&&a[3].ms-b[3].ms<=5,
      bytes3:a[3].total<=2**20&&a[3].total-b[3].total<=2**19,
      bytes48:a[48].total<=2**22&&a[48].total-b[48].total<=2**21,
      ...Object.fromEntries(controls.map(other=>[other,paired.all.find(p=>p.a===m&&p.b===other).seed.every(x=>x>0)]))
    };
    decisions[m]={checks,pass:Object.values(checks).every(Boolean)};
  }
  return {main,joint,paired,protection,decisions,groups};
}
if(require.main===module)console.log(JSON.stringify(analyze(require('./results.json'),require('./performance.json').reports),null,2));
module.exports={analyze,compare,add,empty,modes,seeds};

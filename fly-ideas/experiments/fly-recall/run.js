'use strict';
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {topology,random32}=require('../fly-memory/topology');
const graph=require('../fly-memory/graph.json');
const {threshold,methods,Bank}=require('./recall');
const {russian,english,shuffled,typo,cut,missing}=require('./data');
const N=4096,cal=1024,novel=2048;
const digest='86c4e6aa9db7c042ec79f339dcb96d42b0075e16b8fc2e86bf0ca57e2dc565ed';
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const perMethod=f=>Object.fromEntries(methods.map(m=>[m,f(m)]));
function dataset(pool,lang,seed) {
  const rand=random32(seed+(lang==='ru'?0:10000));
  const all=shuffled(pool,rand);
  if(new Set(all).size!==all.length || all.length<N+cal+novel) throw Error('Pool');
  const keys=all.slice(0,N), tune=all.slice(N,N+cal), unknown=all.slice(N+cal,N+cal+novel);
  const order=shuffled(keys.keys(),rand);
  const labels=shuffled(keys.keys(),rand);
  const changed=order.slice(0,1024);
  const ids=[...changed.slice(0,256),...order.slice(1024,1792)];
  const current=labels.slice();
  const answers=shuffled(changed.keys(),rand);
  changed.forEach((i,j)=>{current[i]=N+answers[j];});
  const queries=ids.map(i=>({i,clean:keys[i],typo:typo(keys[i],lang,rand),
                                cut:cut(keys[i]),missing:missing(keys[i])}));
  return {keys,tune,unknown,labels,current,changed,queries};
}
function summary() {
  return {n:0,correct:0,wrong:0,refused:0,stale:0,edited:0,editedCorrect:0,
          unfilteredCorrect:0,unfilteredTiesOrEmpty:0,unique:0,uniqueCorrect:0};
}
function counts(keys,fn) {
  const map=new Map();
  for(const s of keys) map.set(fn(s),(map.get(fn(s))||0)+1);
  return map;
}
function evaluate(pool,lang,seed) {
  const d=dataset(pool,lang,seed);
  const real=topology(graph),shuf=topology(graph,seed);
  const bank=new Bank(real,shuf,seed,N);
  const memo=perMethod(()=>new Set()),duplicates=perMethod(()=>0);
  const codeBytes=perMethod(()=>0);
  const tokens=new Set();
  for(let i=0;i<N;i++) {
    const code=bank.add(d.keys[i],d.labels[i]);
    code.grams.forEach(x=>tokens.add(x));
    for(const m of methods) {
      const row=code[m];
      const id=m==='dictionary'?row:m==='grams'?JSON.stringify(row):Buffer.from(row.buffer).toString('base64');
      if(memo[m].has(id)) duplicates[m]++;
      memo[m].add(id);
      codeBytes[m]+=m==='dictionary'?Buffer.byteLength(row):m==='grams'?row.length*4:row.byteLength;
    }
  }
  const missedEdits=perMethod(()=>0);
  for(const i of d.changed) {
    const changed=bank.replace(d.keys[i],d.current[i]);
    for(const m of methods) if(!changed[m]) missedEdits[m]++;
  }
  const margins=perMethod(()=>[]);
  for(const text of d.tune) {
    const results=bank.query(text);
    for(const m of methods) margins[m].push(results[m].gap);
  }
  const thresholds=perMethod(m=>threshold(margins[m]));
  const tuneFalse=perMethod(m=>margins[m].filter(x=>x>thresholds[m]).length);
  const falsePos=perMethod(()=>0);
  for(const text of d.unknown) {
    const results=bank.query(text);
    for(const m of methods) falsePos[m]+=results[m].gap>thresholds[m];
  }
  const tests={};
  for(const kind of ['clean','typo','cut','missing']) {
    const stats=perMethod(summary);
    const freq=kind==='cut'||kind==='missing'?counts(d.keys,kind==='cut'?cut:missing):null;
    for(const sample of d.queries) {
      const {i}=sample, text=sample[kind];
      const results=bank.query(text),edit=d.labels[i]!==d.current[i];
      for(const m of methods) {
        const s=stats[m],r=results[m];
        const accepted=r.gap>thresholds[m],hit=r.value===d.current[i];
        s.n++;s.correct+=accepted&&hit;s.wrong+=accepted&&!hit;s.refused+=!accepted;
        s.edited+=edit;s.editedCorrect+=edit&&hit&&accepted;
        s.stale+=accepted&&edit&&r.value===d.labels[i];
        s.unfilteredCorrect+=hit;s.unfilteredTiesOrEmpty+=r.id===-1;
        if(freq && freq.get(text)===1) {s.unique++;s.uniqueCorrect+=hit&&accepted;}
      }
    }
    tests[kind]=stats;
  }
  return {lang,seed,pool:pool.length,splitHash:sha(JSON.stringify(d)),sharedEdges:shuf.common,
          codeBytes,gramVocabulary:tokens.size,duplicates,missedEdits,thresholds,tuneFalse,falsePos,tests};
}
if(require.main===module) {
  const raw=fs.readFileSync(process.argv[2]);
  if(sha(raw)!==digest) throw Error('Tiny Shakespeare SHA-256');
  const pools={ru:russian(),en:english(raw.toString('utf8'))};
  const out={node:process.version,N,cal,novel,digest,runs:[]};
  for(const lang of ['ru','en']) for(const seed of [211,307,401]) {
    const start=performance.now();
    const row=evaluate(pools[lang],lang,seed);
    out.runs.push(row);
    console.error(lang,seed,Math.round(performance.now()-start),'ms',row.thresholds,row.falsePos);
  }
  process.stdout.write(JSON.stringify(out,null,2)+'\n');
}
module.exports={dataset,evaluate};

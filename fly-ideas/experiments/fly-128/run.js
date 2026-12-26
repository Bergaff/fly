'use strict';
const compact=process.argv.includes('--compact');
const {methods,Encoder128,Packed,threshold}=require(compact?'./compact':'./codes');
const {split,sha}=require('./sample');
const {cut,missing}=require('../fly-recall/data');
const byMethod=f=>Object.fromEntries(methods.map(m=>[m,f(m)]));
function run(d,seed) {
  const encoder=new Encoder128(seed);
  const bank=byMethod(m=>new Packed(m,d.keys.length));
  const records=byMethod(()=>({duplicates:0,missed:0,calFalse:0,novelFalse:0,tests:{}}));
  const known=byMethod(()=>new Set());
  d.keys.forEach((s,i)=>{
    const codes=encoder.codes(s);
    for(const m of methods) {
      const c=codes[m];
      bank[m].add(c,d.labels[i]);
      const id=Buffer.from(c.buffer).toString('base64');
      if(known[m].has(id)) records[m].duplicates++;
      known[m].add(id);
    }
  });
  for(const m of methods) {
    known[m].clear();
    records[m].bytes=bank[m].data.byteLength;
    records[m].digest=sha(Buffer.from(bank[m].data.buffer));
  }
  for(const idx of d.changed) {
    const q=encoder.codes(d.keys[idx]);
    for(const m of methods) if(!bank[m].replace(q[m],d.current[idx])) records[m].missed++;
  }
  const query=s=>{
    const code=encoder.codes(s);
    return byMethod(m=>bank[m].match(code[m]));
  };
  const tune=d.tune.map(query);
  for(const m of methods) {
    const gaps=tune.map(r=>r[m].gap);
    const t=threshold(gaps);
    records[m].threshold=t;
    records[m].calFalse=gaps.filter(v=>v>t).length;
  }
  for(const text of d.unknown) {
    const r=query(text);
    for(const m of methods) records[m].novelFalse+=r[m].gap>records[m].threshold;
  }
  const pairs={};
  for(const kind of ['clean','typo','cut','missing']) {
    const freq=new Map(),fn=kind==='cut'?cut:kind==='missing'?missing:null;
    if(fn) for(const key of d.keys) freq.set(fn(key),(freq.get(fn(key))||0)+1);
    const rows=byMethod(()=>({n:0,correct:0,wrong:0,refused:0,unfiltered:0,edited:0,editedCorrect:0,
                              stale:0,unique:0,uniqueCorrect:0}));
    // Per-query outcomes allow paired counts without exporting any text.
    const flags=byMethod(()=>[]);
    for(const q of d.queries) {
      const r=query(q[kind]);
      for(const m of methods) {
        const s=rows[m],v=r[m];
        const accepted=v.gap>records[m].threshold;
        const hit=v.value===d.current[q.i],edit=d.current[q.i]!==d.labels[q.i];
        s.n++;s.correct+=accepted&&hit;s.wrong+=accepted&&!hit;s.refused+=!accepted;
        s.unfiltered+=hit;s.edited+=edit;s.editedCorrect+=edit&&accepted&&hit;
        s.stale+=edit&&accepted&&v.value===d.labels[q.i];
        if(fn&&freq.get(q[kind])===1) {s.unique++;s.uniqueCorrect+=accepted&&hit;}
        flags[m].push(Number(accepted&&hit));
      }
    }
    pairs[kind]=byMethod(m=>Buffer.from(flags[m].reduce((a,v,i)=>{
      a[i>>3]|=v<<(i&7);return a;
    },new Uint8Array(128))).toString('base64'));
    for(const m of methods) records[m].tests[kind]=rows[m];
  }
  return {seed,commonEdges:encoder.other.common,records,pairs};
}
if(require.main===module) {
  const out={node:process.version,splitSeed:557,sets:[]};
  for(const lang of ['ru','en']) {
    const {d,fresh,hash}=split(lang,process.argv[2]);
    const set={lang,fresh,hash,runs:[]};
    for(const seed of [601,701,809]) {
      const start=performance.now();
      const r=run(d,seed);set.runs.push(r);
      console.error(lang,seed,Math.round(performance.now()-start),'ms',
        byMethod(m=>['typo','cut','missing'].reduce((s,k)=>s+r.records[m].tests[k].correct,0)));
    }
    out.sets.push(set);
  }
  process.stdout.write(JSON.stringify(out,null,2)+'\n');
}
module.exports={run};

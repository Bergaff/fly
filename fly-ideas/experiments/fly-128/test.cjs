'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {topology}=require('../fly-memory/topology');
const graph=require('../fly-memory/graph.json');
const {grams,Features,Layer}=require('../fly-recall/recall');
const {methods,Encoder128,scoreAll,Packed,threshold}=require('./codes');
const {aggregate}=require('./stats');
const {split}=require('./sample');
const encoder=new Encoder128(601);
const words=['серый свитер ольги','серый свитр ольги','фонарь игоря','мой рыжий кот'];
const codes=words.map(s=>encoder.codes(s));

test('no prior whole keys and no leakage across roles',()=>{
  for(const lang of process.env.TEXT?['ru','en']:['ru']) {
    const {d,used,fresh}=split(lang,process.env.TEXT);
    assert.equal(fresh,lang==='ru'?9498:12520);
    const all=[...d.keys,...d.tune,...d.unknown];
    assert.equal(new Set(all).size,7168);
    assert(!all.some(k=>used.has(k)));
    assert.equal(d.queries.filter(q=>d.labels[q.i]!==d.current[q.i]).length,256);
  }
});
test('128 stored bytes per key, exact replacement and collision rejection',()=>{
  for(const m of methods) {
    const b=new Packed(m,4);
    for(const [i,c] of codes.entries()) {
      assert.equal(c[m].byteLength,128);
      b.add(c[m],10+i);
    }
    assert.equal(b.data.byteLength,512);
    assert.equal(b.labels.byteLength,8);
    assert(b.replace(codes[0][m],123));
    assert.equal(b.match(codes[0][m]).value,123);
    assert.equal(b.match(codes[1][m]).value,11);
    assert(!b.replace(encoder.codes('чернослив')[m],9));
    const collision=new Packed(m,2);
    collision.add(codes[0][m],0);collision.add(codes[0][m],1);
    assert.equal(collision.match(codes[0][m]).id,-1);
    assert(!collision.replace(codes[0][m],123));
    assert.deepEqual([...collision.labels],[0,1]);
  }
});
test('packed scores equal independent unpacking',()=>{
  const unpack=a=>Array.from(a).flatMap(v=>[(v&15)-7,(v>>4)-7]);
  const bits=a=>Array.from(a,v=>v.toString(2).padStart(32,'0').split('').reverse()).flat().map(Number);
  const x=new Features(601,274).encode(grams(words[0]));
  const q=unpack(codes[0].quant);
  for(let i=0;i<256;i++)assert.equal(q[i],Math.max(-7,Math.min(7,Math.round(x[i]/.025)))||0);
  const signs=bits(codes[0].bits);
  for(let i=0;i<1024;i++) {
    const dot=x.reduce((s,v,j)=>s+v*encoder.matrix[274*i+j],0);
    assert.equal(signs[i],Number(dot>=0));
  }
  for(const code of codes) {
    const v=unpack(code.quant);
    const cos=q.reduce((s,n,j)=>s+n*v[j],0)/(Math.hypot(...q)*Math.hypot(...v));
    assert(Math.abs(cos-scoreAll('quant',code.quant,codes[0].quant)[0])<1e-10);
    const matches=bits(code.bits).filter((x,j)=>x===signs[j]).length;
    assert.equal(matches/1024,scoreAll('bits',code.bits,codes[0].bits)[0]);
    for(const m of ['fly','shuffle']) {
      const expected=code[m].filter(v=>codes[0][m].includes(v)).length;
      assert.equal(expected/64,scoreAll(m,code[m],codes[0][m])[0]);
    }
  }
});
test('same features as previous graph, changed partners with fixed degrees',()=>{
  const x=new Features(601,274).encode(grams(words[0]));
  const g=topology(graph);
  assert.deepEqual(codes[0].fly,new Layer(g).encode(x));
  const degrees=h=>{
    const d=new Uint32Array(274);
    for(const r of h.rows) for(const j of r)d[j]++;
    return d;
  };
  for(const seed of [601,701,809]) {
    const s=topology(graph,seed);
    assert.deepEqual(degrees(s),degrees(g));
    assert.deepEqual(s.rows.map(r=>r.length),g.rows.map(r=>r.length));
    assert(s.common<g.common/5);
  }
});
test('calibration cap holds including ties',()=>{
  const gaps=Array.from({length:1024},(_,i)=>(i%53)/64);
  assert(gaps.filter(x=>x>threshold(gaps)).length<=10);
  assert.equal(threshold(new Array(1024).fill(.25)),.25);
});
test('saved accounting and paired outcomes',()=>{
  const data=require('./results.json');
  assert.deepEqual(data.sets.map(s=>s.lang),['ru','en']);
  for(const s of data.sets) {
    if(s.lang==='ru'||process.env.TEXT) assert.equal(split(s.lang,process.env.TEXT).hash,s.hash);
    assert.deepEqual(s.runs.map(r=>r.seed),[601,701,809]);
    for(const r of s.runs) for(const m of methods) {
      const rec=r.records[m];
      assert.equal(rec.bytes,128*4096);
      assert(rec.calFalse<=10);
      for(const k of ['clean','typo','cut','missing']) {
        const a=rec.tests[k];
        assert.equal(a.n,1024);assert.equal(a.edited,256);
        assert.equal(a.correct+a.wrong+a.refused,a.n);
        assert(a.unfiltered>=a.correct);
        assert(a.editedCorrect+a.stale<=a.edited);
        const bytes=Buffer.from(r.pairs[k][m],'base64');
        assert.equal(bytes.length,128);
        assert.equal([...bytes].reduce((z,v)=>z+v.toString(2).split('1').length-1,0),a.correct);
      }
    }
  }
  const t=aggregate(data);
  for(const m of methods) {
    const p=t[m].pairs;
    assert.equal(t[m].all.n,18432);
    assert.equal(t.fly.all.correct,p.flyOnly+p.both);
    assert.equal(t[m].all.correct,p.otherOnly+p.both);
  }
});
test('85 cells in 128 bytes with overlap computed from packed storage',()=>{
  const compact=require('./compact');
  const g=new compact.Encoder128(601);
  const c=words.map(w=>g.codes(w));
  const indices=Uint16Array.from({length:85},(_,i)=>i*44);
  assert.deepEqual(compact.unpack(compact.pack(indices)),indices);
  for(const name of ['fly','shuffle']) {
    const b=new compact.Packed(name,4);
    for(const [j,row] of c.entries()) {
      const packed=row[name],ids=compact.unpack(packed);
      assert.equal(packed.byteLength,128);
      assert.equal(packed[127]>>>4,0);
      assert.equal(new Set(ids).size,85);
      assert(codes[j][name].every(i=>ids.includes(i)));
      b.add(packed,j);
    }
    const query=g.codes('бордовый фонарь игоря')[name];
    const ids=compact.unpack(query);
    const ref=c.map(row=>compact.unpack(row[name]).filter(i=>ids.includes(i)).length/85);
    assert.equal(b.match(query).first,Math.max(...ref));
    assert.equal(b.match(c[1][name]).value,1);
    assert(b.replace(c[1][name],101));
    assert.equal(b.match(c[1][name]).value,101);
  }
});
test('tighter packing uses same split, noise, degrees and byte cap',()=>{
  const base=require('./results.json'),extra=require('./packed85.json');
  for(const [i,s] of extra.sets.entries()) {
    assert.equal(s.hash,base.sets[i].hash);
    for(const [j,r] of s.runs.entries()) {
      const ref=base.sets[i].runs[j];
      assert.equal(r.seed,ref.seed);assert.equal(r.commonEdges,ref.commonEdges);
      for(const m of ['fly','shuffle']){
        assert.equal(r.records[m].bytes,524288);
        assert(r.records[m].calFalse<=10);
        for(const [k,t] of Object.entries(r.records[m].tests)) {
          assert.equal(t.n,ref.records[m].tests[k].n);
          assert.equal(t.unique,ref.records[m].tests[k].unique);
          assert.equal(t.correct+t.wrong+t.refused,t.n);
        }
      }
    }
  }
  for(const m of ['fly','shuffle']) assert.equal(aggregate(extra)[m].all.n,18432);
});

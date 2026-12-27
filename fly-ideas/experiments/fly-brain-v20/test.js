'use strict';
const assert=require('node:assert/strict');
const api=require('./study'),{random32}=require('../fly-memory/topology');
const {data,hash,manifest}=require('./inputs');
const {measure,encodeBank}=require('./run');
const {analyze,periods}=require('./analyze');
const ext=require('./extension'),{summarize}=require('./extra-stats');
function invariantChecks(){
  assert.deepEqual(manifest(),require('./manifest.json'));
  const reserved=ext.buildData();
  assert.deepEqual(ext.manifest(reserved),require('./reserve-inputs.json'));
  const seed=api.seeds[0],C=3;
  for(const [t,d] of Object.entries(data)){
    assert.equal(d.raw.length,t==='digits'?2880:1920);
    assert.deepEqual(reserved[t].mu,d.mu);assert.deepEqual(reserved[t].scale,d.scale);
    const s=api.schedule(d,seed),X=encodeBank(d,seed);
    const rand=random32(seed);
    for(const kind of api.types){
      const graph=api.graph(kind,seed);
      for(const id of [0,1,29,d.raw.length-1]){
        const v=ext.dense(X.lift[id],graph);
        const ids=Array.from(v.keys()).sort((i,j)=>v[j]-v[i]||i-j);
        for(const k of api.widths)assert.deepEqual(X[kind+k][id],Uint16Array.from(ids.slice(0,k)).sort());
      }
    }
    for(const m of api.methods){
      const enc=api.encoder(m,d.n,seed),cfg=api.config(m,d.n);
      const x=X[cfg.code][0],z=X[cfg.code][1];
      for(const id of [0,5,d.raw.length-1])assert.deepEqual(enc.encode(d.raw[id]),X[cfg.code][id]);
      const net=api.learner(m,d.n,C);
      net.teach(x,2);assert.equal(net.predict(x,.5),2);
      const init=hash([net.W,net.memory,net.norm]);
      net.predict(z,rand());assert.equal(init,hash([net.W,net.memory,net.norm]));
      const other=hash([net.W[0],net.W[2]]);
      net.reward(z,1,-1);
      if(cfg.kind==='delta'){
        assert.equal(other,hash([net.W[0],net.W[2]]));
        assert.equal(net.W[1].some(v=>v!==0),true);
        if(cfg.k)assert.deepEqual([...net.W[1].keys()].filter(j=>net.W[1][j]!==0),[...z]);
      }else assert.equal(init,hash([net.W,net.memory,net.norm]));
      const q=api.learner(m,d.n,C);
      q.reward(x,1,1);assert.equal(q.predict(x,.24),1);
    }
    if(process.argv.includes('--inputs'))continue;
    const scores=require('./scores.json');
    // A rerun of one method checks every read-only period with a full parameter hash.
    let before;
    const result=measure(d,s,'real64',X.real64,(net,start)=>{
      const h=hash([net.W,net.memory,net.norm]);
      if(start)before=h;else assert.equal(h,before);
    });
    assert.deepEqual(result,scores.runs[0].tasks[t].real64);
    assert.deepEqual(ext.trial(reserved[t],ext.schedule(reserved[t],ext.seeds[0]),'free64'),
      require('./extra.json').runs[0].tasks[t].free64);
  }
  console.log('Input integrity, graph controls, local updates, top-k and calibration OK');
}
function verifyScores(){
  const scores=require('./scores.json'),extra=require('./extra.json');
  const analysis=analyze(scores),other=summarize(extra);
  assert.deepEqual(analysis,require('./analysis.json'));assert.deepEqual(other,require('./additional.json'));
  let tests=0,rewards=0,labels=0;
  for(const [i,r] of scores.runs.entries())for(const [t,d] of Object.entries(data)){
    const C=d.C,N=128*C;
    for(const m of api.methods){
      const z=r.tasks[t][m];tests+=z.reads;
      assert.equal(z.reads,Object.values(d.tests).flat().length*15);
      assert.match(z.digest,/^[0-9a-f]{64}$/);
      for(const [key,cap] of [['before',C],['after',C/2]]){
        assert.equal(z.rewards[key].length,32);assert(z.rewards[key].every(v=>v>=0&&v<=cap));
        rewards+=32*cap;
      }
      labels+=32*C;
      for(const [period,a] of Object.entries(z.out)){
        assert(Object.values(a).every(x=>Number.isInteger(x)&&x>=0&&x<=N));
        assert.equal(a.old+a.new,a.last);assert(a.lost<=a.old0&&a.lost>=a.old0-a.old);
        assert.equal(a.unchanged0+a.changed0,a.before32);
        for(const k of [1,4,16,32]){
          const p='after'+k;
          assert.equal(a[p+'Changed']+a[p+'Keep'],a[p]);assert(a[p+'Changed']+a[p+'Stale']<=N/2);
          assert(a[p+'Lost']<=a.unchanged0&&a[p+'Lost']>=a.unchanged0-a[p+'Keep']);
        }
        if(['proto','realProto','swapProto','randomProto'].includes(m))assert.equal(a.last,a.mix16);
      }
      if(t==='digits'){
        let x=0;
        for(const period of periods){
          const a=r.tasks[period==='writers'?'digits':'gas'][m].out[period];
          const n=period==='writers'?1280:768;
          x+=(period==='writers'?0.5:0.25)*(a.mix1+a.mix16+a.last+a.before32+a.after32)*20/n;
        }
        assert(Math.abs(analysis.main[i][m]-x)<1e-10);
      }
    }
  }
  for(const r of extra.runs)for(const m of ext.methods)for(const p of periods){
    const o=r.tasks[p==='writers'?'digits':'gas'][m].out[p];
    for(const x of Object.values(o))tests+=x.ny+x.nn;
  }
  const estimate=require('./performance.json');
  for(const [t,d] of Object.entries(data))for(const m of api.methods){
    const x=estimate.reports[t][m];
    assert.equal(x.encoder,api.encoder(m,d.n,api.seeds[0]).bytes);
    assert.equal(x.state,scores.runs[0].tasks[t][m].peaks.mixed);
    assert.equal(x.bytes,x.encoder+x.calibration+x.state);
  }
  console.log({tests,rewards,labels,additionalFeedback:ext.methods.length*ext.seeds.length*32*(9+3+6+3)});
}
invariantChecks();
if(!process.argv.includes('--inputs'))verifyScores();

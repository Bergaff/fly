'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const api=require('./memory'),{hash,manifest}=require('./inputs'),{corpus,schedule,seeds,domains}=require('./task');
const {normalize,fingerprint,methods,archives}=api;
function grid(m){
  const archive=archives.includes(m);
  const variants=m==='hybrid'?[.1,.25,.5].map(weight=>({weight})):archive?[{}]:
    (m==='mlp'?[.03,.1,.3]:[.25,.6,1]).map(rate=>({rate}));
  const min=archive?[0,.1,.2,.3,.4,.5,.6]:[0,.05,.1,.2,.4,.6,.8],gap=[0,.02,.05,.1,.2];
  return variants.map(v=>({variant:v,options:min.flatMap(a=>gap.map(b=>({...v,min:a,gap:b})))}));
}
function cacheFor(db){
  const fp=new Map(db.keys.map((s,i)=>[fingerprint(normalize(s)),i]));
  const lex=new Map(),pre=db.keys.map(v=>api.features(normalize(v)));
  function options(m,seed,cfg,memo){
    const g=api.graphFor(m,seed);
    const code=k=>{
      if(!memo.has(k))memo.set(k,api.encode(m,k,seed,g));
      return memo.get(k);
    };
    if(m!=='text'&&m!=='hybrid')return {code};
    function compare(key,id,x,payload){
      let row=lex.get(key);
      if(!row){row=new Float64Array(db.keys.length).fill(-1);lex.set(key,row);}
      const j=fp.get(id);
      if(row[j]<0)row[j]=api.dice(m==='text'?x:x.ids,pre[j]);
      return m==='text'?row[j]:(1-cfg.weight)*row[j]+cfg.weight*api.dice(x.code,payload.code);
    }
    return {code,compare};
  }
  return options;
}
function stream(db,s,m,cfg,options,dev=false){
  const net=api.create(m,s.seed,cfg,options);
  const write=(ids,labels)=>{for(const i of ids)net.write(db.keys[i],labels[i]);};
  const query=keys=>keys.map(x=>net.read(x));
  const old=()=>query(db.keys.slice(0,320).filter((_,j)=>s.first.includes(j)));
  const evaluate=()=>({exact:query(db.keys.slice(0,320)),typo:query(s.typo),alt:query(db.alt),unknown:query(db.unknown)});
  write(s.first,s.labels);
  const start=dev?null:old();
  write(s.next,s.labels);write(s.update,s.revised);
  const changed=dev?null:old();
  write(s.last,s.labels);
  const main=evaluate(),base=net.info();
  if(dev)return {main};
  write(s.background,s.labels);
  const stress=evaluate(),end=net.info();
  return {start,changed,main,stress,base,end};
}
const parts=['exact','typo','alt','unknown'];
function evaluate(rows,s,cfg){
  let score=0,falseYes=0;
  for(const k of parts){
    let correct=0;
    rows[k].forEach((row,i)=>{
      const a=api.decision(row,cfg);
      if(k==='unknown'){if(a<0)correct++;else falseYes++;}
      else if(a===s.revised[i])correct++;
    });
    score+=correct/rows[k].length/4;
  }
  return {score,falseYes};
}
function pack(run,db,s,m,cfg){
  const answers=arr=>arr.map(x=>{const a=api.decision(x,cfg);return a<0?'-':a.toString(16);}).join('');
  function phase(rows){
    const codes=Object.fromEntries(parts.map(k=>[k,answers(rows[k])]));
    const hits={};
    if(archives.includes(m))for(const k of parts.slice(0,3)){
      hits[k]=rows[k].reduce((n,r,i)=>n+Number(api.decision(r,cfg)>=0&&r.found===fingerprint(normalize(db.keys[i]))),0);
    }
    return {codes,hits,...evaluate(rows,s,cfg)};
  }
  return {start:answers(run.start),changed:answers(run.changed),base:run.base,end:run.end,
    main:phase(run.main),stress:phase(run.stress)};
}
function trial(split,db,s,cache,selected){
  const rows={};
  for(const m of methods){
    const memo=new Map();
    if(split==='dev'){
      rows[m]=grid(m).flatMap(({variant,options})=>{
        const {main}=stream(db,s,m,variant,cache(m,s.seed,variant,memo),true);
        return options.map(cfg=>evaluate(main,s,cfg));
      });
    }else{
      const cfg=selected[m];
      rows[m]=pack(stream(db,s,m,cfg,cache(m,s.seed,cfg,memo)),db,s,m,cfg);
    }
  }
  return rows;
}
function select(runs){
  const selected={},ranking={},scores={};
  const order=(x,y)=>y.score-x.score||x.falseYes-y.falseYes||x.j-y.j;
  for(const m of methods){
    const gridScores=grid(m).flatMap(v=>v.options).map((cfg,j)=>({j,cfg,
      score:runs.reduce((a,r)=>a+r.rows[m][j].score,0)/runs.length,
      falseYes:runs.reduce((a,r)=>a+r.rows[m][j].falseYes,0)}));
    scores[m]=gridScores;
    const winner=gridScores.slice().sort(order)[0];
    selected[m]=winner.cfg;ranking[m]=winner;
  }
  const app=['text','hybrid'].sort((a,b)=>order({...ranking[a],j:0},{...ranking[b],j:0}))[0];
  return {selected,app,ranking,scores};
}
function execute(split,folder){
  assert(['dev','test'].includes(split));
  const frozen=require('./manifest.json');
  assert.deepEqual(manifest(),frozen);
  const selection=split==='test'?require('./selection.json'):null;
  if(selection)assert.equal(selection.inputs,hash(frozen));
  const inputs=hash(frozen),config=hash(selection);
  if(folder)fs.mkdirSync(folder,{recursive:true});
  const runs=[];
  for(const domain of domains){
    const db=corpus(split,domain),cache=cacheFor(db);
    for(const seed of seeds[split]){
      const file=folder&&path.join(folder,split+'-'+domain+'-'+seed+'.json');
      const s=schedule(split,domain,seed);
      let rows;
      if(file&&fs.existsSync(file)){
        const prior=JSON.parse(fs.readFileSync(file,'utf8'));
        assert.equal(prior.inputs,inputs);assert.equal(prior.config,config);assert.equal(prior.flow,hash(s));
        assert.equal(hash(prior.rows),prior.digest);rows=prior.rows;
      }else{
        rows=trial(split,db,s,cache,selection?.selected);
        if(file){
          const tmp=file+'.'+process.pid+'.tmp';
          fs.writeFileSync(tmp,JSON.stringify({inputs,config,flow:hash(s),digest:hash(rows),rows}),{flag:'wx'});
          fs.renameSync(tmp,file);
        }
      }
      runs.push({domain,seed,rows});console.error(split,domain,seed,'OK');
    }
  }
  return split==='dev'?{inputs,...select(runs)}:{inputs,config,runs};
}
if(require.main===module)console.log(JSON.stringify(execute(process.argv[2],process.argv[3])));
module.exports={grid,parts,stream,pack,cacheFor,evaluate,select,execute};

'use strict';
const {rules,Plastic,Dictionary}=require('./learner');
const {fresh,schedule,encode}=require('./stream');
const {sha}=require('../fly-128/sample');
const groups=['A','B','C','D','N'];
function outcomes() {
  return {n:0,correct:0,refused:0,previous:0,original:0,initiallyRight:0,retained:0};
}
function evaluate(model,codes,truth,initial,previous,atStart) {
  const out=Object.fromEntries(groups.map(k=>[k,outcomes()]));
  const predictions=[];
  for(let i=0;i<codes.length;i++) {
    if(truth[i]===-1)continue;
    const r=out[groups[Math.min(i>>8,4)]];
    const answer=model.read(codes[i]).id;
    predictions[i]=answer;
    r.n++;
    r.correct+=answer===truth[i];
    r.refused+=answer<0;
    if(i>=512&&i<1024&&previous) {
      r.previous+=answer===previous[i]&&answer!==truth[i];
      r.original+=answer===initial[i]&&answer!==truth[i];
    }
    if(i<512&&atStart&&atStart[i]===initial[i]) {
      r.initiallyRight++;r.retained+=answer===initial[i];
    }
  }
  return {out,predictions};
}
function experiment(rule,classes,bank,plan,custom=null,capture=null) {
  const dict=rule==='dictionary';
  const model=custom??(dict?new Dictionary():new Plastic(rule,classes));
  const codeKey=dict?'texts':rule==='shuffle'?'shuffle':'real';
  const x=bank.exact[codeKey],truth=Array(2048).fill(-1);
  const {first,check,rounds,again,labels,second,third}=plan;
  const report={};
  for(const i of first) {
    model.write(x[i],labels[i]);
    truth[i]=labels[i];
  }
  const base=evaluate(model,x,truth,labels);
  report.start=base.out;
  const inspect=(previous,probe=x)=>evaluate(model,probe,truth,labels,previous,base.predictions).out;
  const confirmation={trials:0,hits:0,updates:0};
  for(const i of check) {
    const y=model.read(x[i]).id;
    const correct=y===truth[i];
    confirmation.trials++;confirmation.hits+=correct;
    confirmation.updates+=model.confirm(x[i],y,correct);
  }
  report.confirmation=confirmation;report.confirmed=inspect();
  const events={};
  for(const k of ['new','edit','again']) events[k]={n:0,immediate:0,weak:0,other:0};
  function show(i,target,kind) {
    const r=events[kind];
    const old=truth[i];
    const {previous,weakened}=model.write(x[i],target,kind!=='new');
    truth[i]=target;
    r.n++;r.immediate+=model.read(x[i]).id===target;
    r.weak+=weakened;r.other+=weakened&&previous!==old;
  }
  report.rounds=[];
  for(const round of rounds) {
    for(const i of round)show(i,second[i],i>=1024?'new':'edit');
    report.rounds.push(inspect(labels));
  }
  if(capture) for(const code of x)capture.push(model.read(code).id);
  report.typo=inspect(labels,bank.noisy[codeKey]);
  for(const i of again)show(i,third[i],'again');
  report.again=inspect(second);
  report.events=events;
  return report;
}
function main(file) {
  const result={node:process.version,sets:[]};
  for(const lang of ['ru','en']) {
    const {keys,available,hash}=fresh(lang,file);
    const set={lang,available,hash,runs:[]};result.sets.push(set);
    for(const seed of [1117,1201,1301]) {
      const bank=encode(keys,lang,seed);
      for(const classes of [32,128]) {
        const plan=schedule(seed,classes);
        const row={seed,classes,streamHash:sha(JSON.stringify(plan)),common:bank.commonEdges,
                   collisions:bank.collisions,models:{}};
        for(const rule of rules) row.models[rule]=experiment(rule,classes,bank,plan);
        set.runs.push(row);
        console.error(lang,seed,classes,'complete');
      }
    }
  }
  return result;
}
if(require.main===module)process.stdout.write(JSON.stringify(main(process.argv[2]))+'\n');
module.exports={experiment,evaluate,groups};

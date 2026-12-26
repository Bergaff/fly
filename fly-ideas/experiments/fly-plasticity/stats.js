'use strict';
const {rules}=require('./learner');
function rows(data,classes,lang='all') {
  return data.sets.filter(s=>lang==='all'||s.lang===lang).flatMap(s=>s.runs.filter(r=>r.classes===classes));
}
function summary(models,stage='main') {
  const phase=m=>stage==='main'?m.rounds[3]:stage==='again'?m.again:m.typo;
  const total=f=>models.reduce((n,r)=>n+f(r),0);
  const sum=(keys,field)=>total(m=>[...keys].reduce((n,k)=>n+phase(m)[k][field],0));
  const pct=(n,d)=>d?100*n/d:null;
  const rate=(s,f='correct')=>pct(sum(s,f),sum(s,'n'));
  const [A,B,C,D,N]=[...'ABCDN'].map(k=>rate(k));
  const old=rate('AB'),edit=rate('CD');
  const ev=stage==='again'?'again':'edit';
  return {A,B,C,D,N,old,edit,balanced:(old+edit+N)/3,overall:rate('ABCDN'),
    stale:rate('CD','previous'),initial:rate('CD','original'),refused:rate('ABCDN','refused'),
    retained:pct(sum('AB','retained'),sum('AB','initiallyRight')),
    initialAccuracy:100*total(m=>m.start.A.correct+m.start.B.correct)/(models.length*512),
    confirmed:total(m=>m.confirmation.hits),updates:total(m=>m.confirmation.updates),
    immediate:pct(total(m=>m.events[ev].immediate),total(m=>m.events[ev].n)),
    immediateNew:pct(total(m=>m.events.new.immediate),total(m=>m.events.new.n)),
    weak:total(m=>m.events[ev].weak),other:total(m=>m.events[ev].other),
    correct:sum('ABCDN','correct'),n:sum('ABCDN','n')};
}
function table(group,stage='main') {
  return Object.fromEntries(Object.keys(group[0].models).map(r=>[r,summary(group.map(row=>row.models[r]),stage)]));
}
if(require.main===module) {
  const data=require('./results.json');
  for(const size of [32,128]){
    const all=rows(data,size);
    const t=table(all),last=table(all,'again'),typo=table(all,'typo');
    console.log(size,'old edited new balanced overall A B C D stale retained refusal, 2nd-edit 2nd-stale 2nd-initial typo');
    for(const k of rules) {
      const row=t[k];
      console.log(k,...['old','edit','N','balanced','overall','A','B','C','D','stale','retained','refused']
        .map(n=>row[n].toFixed(2)),...[last[k].edit,last[k].stale,last[k].initial,typo[k].overall].map(n=>n.toFixed(2)));
    }
    console.log('both',t.both);
    console.log('pair',rules.join(' '));
    for(const row of all)console.log(row.seed,...Object.values(table([row])).map(r=>r.balanced.toFixed(2)));
  }
}
module.exports={rows,summary,table};

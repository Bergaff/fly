'use strict';
const {pooled,paired}=require('./stats');
for(const file of ['followup','pairs']){
  const {runs,strengths=[.2,.3]}=require('./'+file+'.json');
  const main=file==='pairs'?24:12;
  console.log(file,'seeds',runs.map(r=>r.seed).join(' '),'levels',strengths.join(' '));
  for(const mode of Object.keys(runs[0].models)){
    for(const d of [12,24]){
      const rows=strengths.map(s=>pooled(runs,mode,s,d));
      console.log(mode,d,rows.map(r=>(100*r.correct/r.n).toFixed(2)).join(' '),
        'counts',rows.map(r=>r.correct).join(' '));
    }
    console.log('per seed',runs.map(r=>r.models[mode].cases[.2][main].correct).join(' '),
      'full minus control',paired(runs,mode,.2,main).join(' '));
  }
}
// Exploratory analysis. Exclude all episodes that repeated the initial cue.
const {generate}=require('./episodes');
for(const file of ['results','followup','pairs']){
  const {runs}=require('./'+file+'.json');
  for(const d of [12,24]){
    const level=file==='results'?'weak':.2;
    const counts={},bySeed=[];
    let n=0;
    for(const run of runs){
      const {test,key}=generate(run.seed);
      const subset=test.map((row,i)=>i).filter(i=>!test[i].noise.slice(0,d).includes(test[i].cue));
      n+=subset.length;bySeed.push(subset.length);
      for(const [name,model] of Object.entries(run.models)){
        const answers=model.cases[level][d].answers;
        counts[name]=(counts[name]||0)+subset.filter(i=>answers[i]===key[test[i].cue]).length;
      }
    }
    console.log(file,d,'without repeats',n,bySeed.join(' '),JSON.stringify(counts));
  }
}

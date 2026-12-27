'use strict';
const {runs}=require('./joint.json'),{pooled}=require('./stats');
for(const m of Object.keys(runs[0].cases.clean.models)){
  const r=pooled(runs,'noise05',m);
  console.log(m,['clean','noise001','noise05'].map(c=>pooled(runs,c,m).perfect).join(' '),
    'ghost wrong refused lost recovered',r.ghost,r.wrong,r.refused,r.lost,r.recovered,
    'seeds',runs.map(t=>t.cases.noise05.models[m].perfect).join(' '));
}

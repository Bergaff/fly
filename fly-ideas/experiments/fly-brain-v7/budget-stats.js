'use strict';
const {runs}=require('./budget.json'),{pooled}=require('./stats');
for(const mode of require('./budget').modes){
  console.log(mode,'edges',runs.map(r=>r.info[mode].edges).join(' '),'min',runs.map(r=>r.info[mode].minCode).join(' '));
  for(const n of [24,60]){
    const scores=runs.map(r=>r.cases.novel[n].models[mode].perfect);
    console.log(n,scores.join(' '),JSON.stringify(pooled(runs,'novel',n,mode)));
  }
}

'use strict';
const {runs}=require('./stress.json');
const {modes,delays}=require('./stress');
for(const kind of ['repeat','cycle'])for(const mode of modes){
  const counts=d=>runs.map(r=>r.cases[mode][kind][d].both);
  console.log(kind,mode,delays.map(d=>counts(d).reduce((a,b)=>a+b)).join(' '),'at 96',counts(96).join(' '));
}

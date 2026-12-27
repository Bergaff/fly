'use strict';
// Same stream and names in each block. Per-episode wall time, cached codes and gates.
const {setup,network,predict,modes:primary}=require('./memory');
const {zeroReader}=require('./readout'),{winner}=require('../fly-brain-v6/memory');
const modes=['zero',...primary];
const {pairs}=require('./task');
const model=require('./models.json').runs[0];
const env=setup(model,'novel'),rows=pairs(model.seed,24).flatMap(p=>[p.hold,p.remove]);
const nets=modes.map(mode=>mode==='zero'?zeroReader(network('full',env),winner):network(mode,env));
const blocks=Object.fromEntries(modes.map(mode=>[mode,[]]));
let checksum=0;
for(let round=-1;round<7;round++){
  for(let i=0;i<modes.length;i++){
    const index=(i+round+1)%modes.length;
    const net=nets[index],start=process.hrtime.bigint();
    for(const row of rows)for(const answer of predict(net,row))checksum+=answer;
    const us=Number(process.hrtime.bigint()-start)/1000/rows.length;
    if(round>=0)blocks[modes[index]].push(us);
  }
}
const medians=Object.fromEntries(Object.entries(blocks).map(([m,t])=>[m,[...t].sort((a,b)=>a-b)[3]]));
console.log(JSON.stringify({node:process.version,platform:process.platform,arch:process.arch,
  seed:model.seed,delay:24,messages:rows.reduce((s,r)=>s+r.length,0),episodes:rows.length,unit:'us/episode',checksum,medians,blocks},null,2));

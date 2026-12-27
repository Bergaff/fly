'use strict';
// Time end-to-end inference without memoizing any incoming words. All models see the same blocks.
const {models}=require('../fly-brain-v9/run');
const {task,bank}=require('./inputs');
const {prepare,modes}=require('./engine')(task(0));
const model=models[0],cases=bank(0,0).main.typo50,rooms=task(0).rooms;
const names=Object.keys(modes),reports={};
const now=()=>Number(process.hrtime.bigint())/1e6;
const median=xs=>[...xs].sort((a,b)=>a-b)[xs.length>>1];
const rssAtStart=process.memoryUsage().rss;
function block(nets){
  let checksum=0;
  // 48 histories per block, channels in different rooms are not updated on unrelated events.
  for(let base=0;base<48;base+=nets.length){
    const cursors=nets.map(()=>0);
    for(let i=0;i<nets.length;i++)nets[i].reset(cases[(base+i)>>1].noiseSeed);
    for(let j=0;j<9;j++)for(let i=0;i<nets.length;i++){
      const p=cases[(base+i)>>1],net=nets[i];
      while(cursors[i]<p.ends[j])net.step(p.streams[(base+i)%2][cursors[i]++]);
      for(let q=0;q<3;q++)checksum+=net.read(q);
    }
  }
  return checksum;
}
for(const mode of names){
  const times=[];
  let prepared;
  for(let i=0;i<3;i++){
    const t=now();prepared=prepare(model,mode);times.push(now()-t);
  }
  const {parameters,fixed,enc}=prepared;
  const report=reports[mode]={parameters,fixed,setupMs:median(times),setupBlocks:times,load:{}};
  for(const n of rooms){
    const nets=Array.from({length:n},()=>prepared.room('typo50'));
    const checksum=block(nets),blocks=[];
    for(let r=0;r<5;r++){
      const t=now(),result=block(nets);
      blocks.push((now()-t)/48);
      if(result!==checksum)throw Error('Different output after reset');
    }
    const {stored,temp}=nets[0];
    report.load[3*n]={ms:median(blocks),blocks,checksum,state:n*stored,total:fixed+n*stored,
      workspace:n*temp+enc.scratch};
  }
  console.error(mode,report.load[3].ms.toFixed(4),report.load[48].total);
}
console.log(JSON.stringify({version:process.version,platform:process.platform,seed:model.seed,
  condition:'typo50',rssAtStart,maxRssKiB:process.resourceUsage().maxRSS,reports},null,2));

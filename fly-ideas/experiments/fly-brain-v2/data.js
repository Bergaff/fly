'use strict';
const {russian,shuffled}=require('../fly-recall/data');
const {random32}=require('../fly-memory/topology');
const {places,sentence}=require('../fly-brain/stream');
const calibration=[2511,2521],test=[2609,2621,2633,2657];
function partition(){
  const rand=random32(2477),groups=new Map();
  for(const key of russian()){
    const item=key.slice(key.indexOf(' ')+1);
    if(!groups.has(item))groups.set(item,[]);
    groups.get(item).push(key);
  }
  const pairs=[];
  for(const group of groups.values()){
    const keys=shuffled(group,rand);
    for(let i=0;i<keys.length;i+=2)pairs.push(keys.slice(i,i+2));
  }
  const mixed=shuffled(pairs,rand);
  const rest=shuffled(mixed.slice(6144).flat(),rand);
  const sets={};
  [...calibration,...test].forEach((seed,j)=>{
    const rows=mixed.slice(j*1024,(j+1)*1024);
    sets[seed]={known:rows.map(r=>r[0]),near:rows.map(r=>r[1]),other:rest.slice(j*1024,(j+1)*1024)};
  });
  const extra='багряный янтарный лазурный фиолетовый стальной пурпурный песочный вишнёвый'.split(' ');
  const load=shuffled(extra.flatMap(color=>Array.from(groups.keys(),s=>color+' '+s)),rand);
  sets[2711]={known:load.slice(0,4096),other:load.slice(4096,8192)};
  const keys=Object.values(sets).flatMap(s=>Object.values(s).flat());
  if(new Set(keys).size!==26624||keys.length!==26624)throw Error('Invalid split');
  return sets;
}
const sets=partition();
function stream(seed){
  const rand=random32(seed+12345),pick=()=>places[Math.floor(rand()*places.length)];
  const {known,...unknown}=sets[seed],truth=known.map(pick);
  const initial=known.map((k,i)=>sentence('K лежит V .',k,truth[i]));
  const edits=shuffled(known.map((_,i)=>i),rand).slice(0,known.length/4).map(i=>{
    const old=truth[i];
    while(truth[i]===old)truth[i]=pick();
    return sentence('K теперь V .',known[i],truth[i]);
  });
  return {initial,edits,known,unknown,truth};
}
module.exports={calibration,test,sets,stream};

'use strict';
const {PhraseReader,Memory,Bloom}=require('./memory');
const {encoder}=require('../fly-brain/brain');
const {stream}=require('./data');
const {sentence}=require('../fly-brain/stream');
const layouts=['real','shuffle','random'];
function make(seed,layout,threshold,extra=false){
  const reader=new PhraseReader(extra?require('./extra.json'):require('./reader.json'));
  const net=new Memory(reader,encoder(layout,seed),threshold);
  const bloom=new Bloom(),wide=extra?new Bloom(8192):null;
  const data=stream(seed);
  for(const text of data.initial){
    const p=reader.parse(text);
    if(p?.value&&net.store(p.key,p.value,false)){bloom.check(p.key,true);wide?.check(p.key,true);}
  }
  for(const text of data.edits){
    const p=reader.parse(text);
    if(p?.value)net.store(p.key,p.value,true);
  }
  return {net,bloom,wide,data};
}
function query(net,reader,key,pattern='где K ?'){
  const p=reader.parse(sentence(pattern,key));
  if(!p||p.value)return {raw:null,answer:null,parsed:false};
  return {...net.inspect(p.key),parsed:p.key===key,extracted:p.key};
}
module.exports={make,query,layouts};

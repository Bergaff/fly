'use strict';
const fs=require('node:fs');
const {random32}=require('../fly-memory/topology');
const {russian,english,shuffled,typo}=require('../fly-recall/data');
const {split,sha}=require('../fly-128/sample');
const {experiment}=require('./run');
const {fresh,schedule,encode}=require('./stream');
const {Corrected}=require('./correction');

function reserved(lang,file) {
  const {used,d}=split(lang,file);
  const old=fresh(lang,file);
  for(const key of [...d.keys,...d.unknown,...d.tune,...d.queries.flatMap(q=>[q.typo,q.missing,q.cut]),...old.keys])used.add(key);
  for(const seed of [1117,1201,1301,1481,1543,1601]){
    const random=random32(seed+800);
    for(const k of old.keys)used.add(typo(k,lang,random));
  }
  const numbers='первый второй третий четвёртый пятый шестой седьмой восьмой девятый десятый одиннадцатый двенадцатый тринадцатый четырнадцатый пятнадцатый шестнадцатый семнадцатый восемнадцатый девятнадцатый двадцатый тридцатый сороковой пятидесятый сотый'.split(' ');
  const endings=[...new Set(russian().map(k=>k.slice(k.indexOf(' '))))];
  const pool=lang==='ru'?numbers.flatMap(n=>endings.map(e=>n+e)):english(fs.readFileSync(file,'utf8'));
  const unseen=pool.filter(x=>!used.has(x));
  const keys=shuffled(unseen,random32(1709)).slice(0,2048);
  if(new Set(keys).size!==2048||keys.some(x=>used.has(x)))throw Error('Overlap');
  return {keys,hash:sha(JSON.stringify(keys)),available:unseen.length};
}
function paired(a,b,truth) {
  const pair={};
  for(const name of ['old','edit','new']){
    const s={fixed:0,lost:0,both:0,neither:0};
    const [start,end]={old:[0,512],edit:[512,1024],new:[1024,2048]}[name];
    for(let i=start;i<end;i++){
      const x=a[i]===truth[i],y=b[i]===truth[i];
      s[x?(y?'both':'lost'):(y?'fixed':'neither')]++;
    }
    pair[name]=s;
  }
  return pair;
}
function main(file) {
  const result={node:process.version,sets:[]};
  for(const lang of ['ru','en']) {
    const {keys,hash,available}=reserved(lang,file);
    const set={lang,hash,available,runs:[]};result.sets.push(set);
    for(const seed of [1741,1801,1901]){
      const bank=encode(keys,lang,seed);
      for(const classes of [32,128]){
        const plan=schedule(seed,classes);
        const row={seed,classes,streamHash:sha(JSON.stringify(plan)),common:bank.commonEdges,
                   collisions:bank.collisions,models:{},paired:{}};
        for(const layout of ['real','shuffle']){
          const out={plain:[],suppress:[]};
          for(const policy of Object.keys(out)){
            row.models[layout+'_'+policy]=experiment(layout,classes,bank,plan,new Corrected(classes,policy),out[policy]);
            if(out[policy].length!==2048)throw Error('Missing prediction');
          }
          row.paired[layout]=paired(out.plain,out.suppress,plan.second);
        }
        set.runs.push(row);
        console.error(lang,seed,classes,'complete');
      }
    }
  }
  return result;
}
if(require.main===module)process.stdout.write(JSON.stringify(main(process.argv[2]))+'\n');
module.exports={reserved,paired};

'use strict';
function makeStream({russian,shuffled,random32}){
  const seeds=[3109,3163,3221],checkpoints=[1024,4096,16384,32768];
  function stream(seed){
    const base=russian();
    const endings=[...new Set(base.map(s=>s.slice(s.indexOf(' '))))];
    const colors='лазурный гранатовый мятный небесный тёмно-синий янтарный бирюзово-синий сливовый кремовый салатовый малиновый дымчатый изумрудный вишнёвый'.split(' ');
    const rand=random32(seed+100000);
    const pool=shuffled([...base,...colors.flatMap(c=>endings.map(s=>c+s))],rand);
    const keys=pool.slice(0,32768),unknown=pool.slice(32768,36864);
    if(unknown.length!==4096||new Set([...keys,...unknown]).size!==36864)throw Error('Invalid split');
    const old=keys.map(()=>Math.floor(48*rand())),truth=old.slice(),blocks=[];
    for(let start=0;start<keys.length;start+=1024){
      const edits=shuffled(Array.from({length:1024},(_,i)=>start+i),rand).slice(0,256);
      for(const i of edits)truth[i]=(old[i]+1+Math.floor(rand()*47))%48;
      blocks.push({start,edits});
    }
    return {keys,unknown,old,truth,blocks};
  }
  return {stream,seeds,checkpoints};
}
if(typeof module!=='undefined')module.exports=makeStream({...require('../fly-recall/data'),...require('../fly-memory/topology')});

'use strict';
function makeRecall({create,input,grams,PhraseReader,random32},model){
  const kinds=['literal','fields','edit','grams','real','shuffle','random'];
  const knownWomen=new Set('анны валерии веры галины дарьи елены ирины ларисы марины марии надежды ольги светланы софьи татьяны юлии елины кати лены маши даши наташи сони'.split(' '));
  const knownMen=new Set('алексея андрея антона артёма бориса вадима василия виктора даниэла дмитрия евгения игоря кирилла льва максима михаила никиты павла петра романа сергея юрия вани пети коли'.split(' '));
  const sex=owner=>knownWomen.has(owner)?'её':knownMen.has(owner)?'его':null;
  const reader=new PhraseReader(model);
  const failure=(status='unknown',reason='нет записи')=>({status,reason});
  const letter=w=>/^[а-яё]+(?:-[а-яё]+)*$/u.test(w);
  function oneEdit(a,b){
    if(Math.abs(a.length-b.length)>1)return false;
    if(a.length>b.length)[a,b]=[b,a];
    let i=0;
    while(i<a.length&&a[i]===b[i])i++;
    if(a.length!==b.length)return a.slice(i)===b.slice(i+1);
    return a.slice(i+1)===b.slice(i+1)||
      (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
  }
  function common(a,b){
    let i=0,j=0,n=0;
    while(i<a.length&&j<b.length){
      if(a[i]===b[j]){n++;i++;j++;}
      else if(a[i]<b[j])i++;
      else j++;
    }
    return n;
  }
  // 0 is a wildcard only in a question. IDs in stored rows start at 1.
  class Store{
    constructor(kind,seed,limits={}){
      if(!kinds.includes(kind))throw Error('Unknown method');
      this.kind=kind;this.seed=seed;this.limits=limits;
      this.strings=new Uint16Array(1024*48);
      this.lengths=new Uint8Array(1024);
      this.roles=new Uint8Array(1024);
      this.head=new Uint16Array(1024);
      this.rows=new Uint16Array(32768*5);
      this.count=0;this.words=0;this.context=null;
      if(['real','shuffle','random'].includes(kind)){
        if(kind==='random')this.encode=w=>{
          let h=2166136261^(seed+9876);
          for(let i=0;i<w.length;i++)h=Math.imul(h^w.charCodeAt(i),16777619);
          const rand=random32(h>>>0),ids=new Set();
          while(ids.size<64)ids.add(Math.floor(rand()*3715));
          return Uint16Array.from(ids).sort();
        };
        else{
          this.graph=create(kind==='real'?'base':kind,seed).graph;
          this.encode=w=>this.graph.best(input(w,seed)).sort();
        }
        this.codes=new Uint16Array(1024*64);
      }
    }
    get bytes(){
      return [this.strings,this.lengths,this.roles,this.head,this.rows,this.codes].reduce((n,a)=>n+(a?.byteLength||0),0)
        +(this.graph?.bytes||0);
    }
    word(id){
      const offset=id*48;
      return String.fromCharCode(...this.strings.subarray(offset,offset+this.lengths[id]));
    }
    find(w){
      for(let i=1;i<=this.words;i++){
        if(this.lengths[i]!==w.length)continue;
        let j=0;
        while(j<w.length&&this.strings[48*i+j]===w.charCodeAt(j))j++;
        if(j===w.length)return i;
      }
      return 0;
    }
    intern(w,role){
      let id=this.find(w);
      if(!id){
        id=++this.words;
        this.lengths[id]=w.length;
        for(let i=0;i<w.length;i++)this.strings[id*48+i]=w.charCodeAt(i);
      }
      if(role===2&&!(this.roles[id]&2)&&this.codes)this.codes.set(this.encode(w),id*64);
      this.roles[id]|=role;
      return id;
    }
    readRow(offset){
      const [color,item,owner,value]=this.rows.subarray(offset,offset+4);
      return {key:[color,item,owner].map(i=>this.word(i)).join(' '),value:this.word(value),owner:this.word(owner)};
    }
    write(text){
      this.context=null;
      const p=reader.parse(text);
      if(!p?.value||text.includes('?'))return failure('invalid','нужна запись о месте');
      const words=p.key.split(' ');
      if(words.length!==3||!words.every(letter)||!/^((в|на|под|у) )[^?!.]+$/u.test(p.value))
        return failure('invalid','укажите цвет, вещь, владельца и место');
      const all=[...words,p.value];
      if(all.some(w=>w.length>48)||this.words+new Set(all.filter(w=>!this.find(w))).size>=1024)
        return failure('invalid','словарь заполнен или фраза слишком длинная');
      const [c,o,a]=words.map(w=>this.find(w));
      let offset=-1;
      if(c&&o&&a)for(let r=this.head[o];r;r=this.rows[(r-1)*5+4]){
        const j=(r-1)*5;
        if(this.rows[j]===c&&this.rows[j+2]===a){offset=j;break;}
      }
      const edit=offset>=0;
      if(!edit&&this.count===32768)return failure('invalid','память заполнена');
      const ids=all.map((w,i)=>this.intern(w,1<<i));
      if(!edit){
        offset=5*this.count;
        this.rows[offset+4]=this.head[ids[1]];
        this.head[ids[1]]=++this.count;
      }
      this.rows.set(ids,offset);
      this.context=words[2];
      return {status:edit?'edited':'written',key:p.key,value:p.value};
    }
    parseQuestion(text){
      const p=reader.parse(text);
      if(!p||p.value||!/(?:^|\s)(где|куда)\s/iu.test(text))return failure('invalid','вопрос не распознан');
      const w=p.key.split(' ');
      if(w.length>3||!w.every(letter))return failure('invalid','проверьте формулировку');
      if(this.kind==='literal'&&w.length!==3)return failure();
      const pronouns=w.filter(t=>['её','ее','его'].includes(t));
      let color='',owner='',item='',pronoun=false;
      if(pronouns.length){
        if(this.kind==='literal')return failure();
        if(pronouns.length>1||w.length<2)return failure('clarify','уточните владельца');
        const pron=pronouns[0].replace('ее','её');
        if(!this.context||sex(this.context)!==pron)return failure('clarify','уточните владельца');
        owner=this.context;pronoun=true;
        const rest=w.filter(t=>t!==pronouns[0]);
        item=rest.at(-1);color=rest.length===2?rest[0]:'';
      }else if(w.length===3)[color,item,owner]=w;
      else if(w.length===2){
        if((this.roles[this.find(w[0])]&1)||/(ый|ий|ой)$/.test(w[0]))[color,item]=w;
        else [item,owner]=w;
      }else item=w[0];
      return {color,item,owner,pronoun,asked:p.key};
    }
    candidates(q){
      const c=this.find(q.color),a=this.find(q.owner),o=this.find(q.item);
      if((q.color&&!(this.roles[c]&1))||(q.owner&&!(this.roles[a]&4)))return [];
      const exact=Boolean(this.roles[o]&2),out=[];
      if(!exact&&['literal','fields'].includes(this.kind))return [];
      const query=!exact&&(this.codes?this.encode(q.item):this.kind==='grams'?grams(q.item):null);
      for(let id=exact?o:1;id<=(exact?o:this.words);id++){
        if(!(this.roles[id]&2))continue;
        let score=exact?1:null;
        for(let r=this.head[id];r;r=this.rows[(r-1)*5+4]){
          const j=(r-1)*5;
          if((c&&this.rows[j]!==c)||(a&&this.rows[j+2]!==a))continue;
          if(score===null){
            if(this.codes)score=common(query,this.codes.subarray(id*64,id*64+64))/64;
            else if(this.kind==='grams'){
              const g=grams(this.word(id));
              score=2*common(g,query)/(g.length+query.length);
            }else score=Number(oneEdit(q.item,this.word(id)));
          }
          if(score>0)out.push({j,score,exact});
        }
      }
      return out.sort((x,y)=>y.score-x.score);
    }
    probe(text){
      const q=this.parseQuestion(text);
      if(q.status)return q;
      const matches=this.candidates(q);
      if(!matches.length)return failure();
      const first=matches[0];
      const ties=matches.filter(m=>m.score===first.score);
      const row=this.readRow(first.j);
      const fields=[0,1,2].filter(col=>ties.some(m=>this.rows[m.j+col]!==this.rows[first.j+col]));
      const reason=fields.length===1?['уточните цвет','уточните предмет','уточните владельца'][fields[0]]:'уточните описание';
      return {q,...row,score:first.score,gap:first.score-(matches[1]?.score||0),exact:first.exact,
        ties:ties.length,reason,choices:ties.slice(0,5).map(m=>this.readRow(m.j).key)};
    }
    ask(text){
      const hit=this.probe(text),result=decide(hit,this.limits);
      this.context=result.status==='answer'&&!hit.q.pronoun&&hit.q.owner?hit.owner:null;
      return result;
    }
  }
  function decide(hit,{threshold=0,gap=0}={}){
    if(hit.status)return hit;
    if(!hit.exact&&hit.score<threshold)return failure();
    if(hit.ties>1)return {...failure('clarify',hit.reason),choices:hit.choices};
    if(!hit.exact&&hit.gap<gap)return failure('clarify','уточните предмет');
    return {status:'answer',key:hit.key,value:hit.value,score:hit.score,exact:hit.exact,pronoun:hit.q.pronoun};
  }
  return {Store,decide,kinds,oneEdit,sex,reader};
}
if(typeof module!=='undefined')module.exports=makeRecall({...require('../fly-brain-v3/banks'),...require('../fly-recall/recall'),
  ...require('../fly-brain-v2/memory'),...require('../fly-memory/topology')},require('../fly-brain-v2/extra.json'));

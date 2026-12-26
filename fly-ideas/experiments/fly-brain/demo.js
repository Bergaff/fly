'use strict';
function startDemo({Brain,encoder},model,report){
  const $=id=>document.getElementById(id);
  const pct=x=>(100*x).toFixed(2).replace('.',',')+'%';
  const reader=new Reader(model),encode=encoder('real',2203);
  const known=new Set(),votes=[],meters=[],numbers=[];
  let brain,key,pending;
  const labels=['А','Б','В','Г','Д'];
  for(const [i,name] of labels.entries()){
    const row=$('authors').tBodies[0].insertRow();
    row.insertCell().textContent=name;
    const bar=document.createElement('span');
    row.insertCell().append(bar);
    meters.push(bar);
    numbers.push(row.insertCell());
    const sel=document.createElement('select');
    sel.setAttribute('aria-label','Вариант автора '+name);
    for(const n of [1,2])sel.add(new Option(String(n),n));
    sel.onchange=cancel;
    row.insertCell().append(sel);
    votes.push(sel);
  }
  function refresh(){
    brain.p.forEach((v,i)=>{
      meters[i].style.width=(v*100)+'%';
      numbers[i].textContent=Math.round(100*v)+'%';
    });
    $('first').disabled=$('second').disabled=!pending;
    $('status').textContent='Вещей '+known.size+' · записей '+brain.writes;
  }
  function cancel(){
    pending=null;refresh();
    $('decision').textContent='Сравните сообщения с текущими голосами.';
  }
  function render(reply,note,subject=''){
    $('reply').textContent=reply;
    $('note').textContent=note;
    const ctx=$('cells').getContext('2d');
    ctx.clearRect(0,0,912,160);
    const code=new Set(subject?encode(subject):[]);
    for(let i=0;i<3715;i++){
      ctx.fillStyle=code.has(i)?'#006554':'#bfcec5';
      ctx.fillRect((i%152)*6,Math.floor(i/152)*6+5,4,4);
    }
    $('legend').textContent='Активно '+code.size+' из 3 715 клеток · ALPN → KC';
    refresh();
  }
  function log(text){
    const li=document.createElement('li');
    li.textContent=text;
    $('log').prepend(li);
    if($('log').children.length>6)$('log').lastChild.remove();
  }
  function reset(){
    brain=new Brain(reader,encode,[76,68,60,52,44]);
    pending=null;key='синий зонт анны';known.clear();
    for(const id of ['one','two','message'])$(id).value=$(id).defaultValue;
    votes.forEach((v,i)=>v.value=i<3?'2':'1');
    $('log').replaceChildren();
    $('decision').textContent='Начните с записи вещи в верхнем поле.';
    render('Память пуста','Нажмите «Выполнить», чтобы сохранить первое сообщение.');
  }
  function processText(text){
    const item=reader.parse(text);
    if(!item||(!item.value&&!text.toLowerCase().includes('где'))||(item.value&&text.includes('?'))){
      render('Фраза не распознана','Попробуйте «Зонт лежит в шкафу» или «Где зонт?».');return;
    }
    const note='Предмет «'+item.key+'». ';
    if(item.value){
      const edit=known.has(item.key);
      if(!brain.labels.includes(item.value)&&brain.labels.length>=64){
        render('Память мест заполнена','Доступно 64 разных места.');return;
      }
      const wrote=brain.store(item.key,item.value,edit);
      known.add(item.key);key=item.key;
      const answer=brain.readKey(key)||'Нет уверенного ответа';
      render(answer,note+(wrote?'Веса изменены.':'Это место уже записано.'),key);
      log(text+' → '+answer);
    }else{
      const answer=known.has(item.key)?brain.ask(text)||'Нет уверенного ответа':'Нет такой записи';
      render(answer,note+(known.has(item.key)?'Чтение без изменения весов.':'Сработала внешняя проверка названия.'),item.key);
      log(text+' → '+answer);
    }
  }
  $('prompt').onsubmit=e=>{e.preventDefault();processText($('message').value);};
  $('ask').onclick=()=>{const q='Где '+key+'?';$('message').value=q;processText(q);};
  $('clear').onclick=reset;
  $('one').oninput=$('two').oninput=cancel;
  $('discuss').onclick=()=>{
    cancel();
    const texts=[$('one').value,$('two').value],items=texts.map(x=>reader.parse(x));
    if(items.some(x=>!x?.value)||items[0].key!==items[1].key||items[0].value===items[1].value){
      $('decision').textContent='Нужны два разных места для одного предмета.';return;
    }
    const subject=items[0].key;
    if(!known.has(subject)){
      $('decision').textContent='Сначала запишите предмет «'+subject+'» в верхнем поле.';return;
    }
    if(new Set([...brain.labels,...items.map(x=>x.value)]).size>64){
      $('decision').textContent='Превышен лимит в 64 места.';return;
    }
    key=subject;
    pending=votes.map(v=>Number(v.value)-1);
    const [result]=brain.discuss(pending.map((v,author)=>({text:texts[v],author})));
    const desc=result.value===null?'Не хватило подтверждений.':result.written?'Место исправлено.':'Подтверждено прежнее место.';
    const answer=brain.readKey(key)||'Нет уверенного ответа';
    $('decision').textContent=desc+' Теперь «'+key+'» → '+answer+'.';
    render(answer,'Предмет «'+key+'». '+desc,key);
    log('Голоса авторов · '+key+' → '+answer);
  };
  ['first','second'].forEach((id,choice)=>$(id).onclick=()=>{
    if(!pending)return;
    pending.forEach((v,i)=>brain.feedback(i,v===choice));
    pending=null;refresh();
    $('decision').textContent='Доверие пересчитано. Уже записанное место осталось прежним.';
  });
  const titles={adaptive:'FlyBrain AI',fixed:'Постоянные веса доверия',majority:'Большинство',plain:'Без ослабления',
    shuffle:'Перемешанные связи',random:'Случайные связи',linear:'Линейный softmax',dictionary:'Точный словарь'};
  function study(){
    const drift=$('regime').value==='drift',rows=summary(report.runs,drift);
    const body=$('study').tBodies[0];
    body.replaceChildren();
    for(const [id,r] of Object.entries(rows)){
      const tr=body.insertRow();
      tr.insertCell().textContent=titles[id];
      for(const k of ['late','changed','stable','window0','window1','window2','window3'])
        tr.insertCell().textContent=pct(r[k].correct/r[k].total);
    }
    $('finding').textContent=drift?'Адаптация помогла после смены качества авторов. В среднем большинство ответило точнее. Преимущество связей MaleCNS не подтвердилось.':
      'При стабильной надёжности исходные оценки доверия оказались точнее адаптивных. Все испытания используют синтетические предложения.';
  }
  $('regime').onchange=study;
  reset();study();
}

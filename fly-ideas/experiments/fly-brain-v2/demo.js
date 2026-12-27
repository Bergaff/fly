'use strict';
function startDemo({Memory,PhraseReader,Bloom,encoder},model,report,threshold){
  const $=id=>document.getElementById(id);
  const pct=x=>(100*x).toFixed(2).replace('.',',')+'%';
  const reader=new PhraseReader(model),encode=encoder('real',2801);
  const votes=[],meters=[],numbers=[];
  let brain,key,pending,bloom,lastQuestion;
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
    $('status').textContent='Первых записей '+brain.trace.count+' · записей '+brain.writes;
  }
  function cancel(){
    pending=null;refresh();
    $('decision').textContent='Сравните сообщения с текущими голосами.';
  }
  function render(reply,note,subject=''){
    $('reply').textContent=reply;
    $('note').textContent=note;
    const score=subject?brain.inspect(subject).score:0;
    const pos=v=>(100*Math.min(1,Math.max(0,v/1.2)))+'%';
    $('limit').textContent='Порог '+threshold.toFixed(3).replace('.',',');
    $('score').textContent='Сходство '+score.toFixed(3).replace('.',',');
    $('bar').style.width=pos(score);
    $('mark').style.left=pos(threshold);
    $('explain').textContent=$('guard').value==='score'?'Черта показывает порог ответа. Сходство не является вероятностью.':'Индикатор показывает отклик клеток. В выбранном режиме порог отключён.';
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
    brain=new Memory(reader,encode,threshold);
    bloom=new Bloom(8192);lastQuestion=null;$('guard').value='score';
    pending=null;key='синий зонт анны';
    for(const id of ['one','two','message'])$(id).value=$(id).defaultValue;
    votes.forEach((v,i)=>v.value=i<3?'2':'1');
    $('log').replaceChildren();
    $('decision').textContent='Начните с записи вещи в верхнем поле.';
    render('Память пуста','Нажмите «Выполнить», чтобы сохранить первое сообщение.');
  }
  function lookup(subject){
    const r=brain.inspect(subject);
    if($('guard').value==='score')return r.answer;
    if($('guard').value==='wide'&&!bloom.check(subject))return null;
    return r.raw;
  }
  function processText(text){
    lastQuestion=null;
    const item=reader.parse(text);
    if(!item||(!item.value&&!/(где|куда)/i.test(text))||(item.value&&text.includes('?'))){
      render('Фраза не распознана','Попробуйте «Зонт лежит в шкафу» или «Где зонт?».');return;
    }
    const note='Предмет «'+item.key+'». ';
    if(item.value){
      const edit=bloom.check(item.key);
      if(!brain.labels.includes(item.value)&&brain.labels.length>=64){
        render('Память мест заполнена','Доступно 64 разных места.');return;
      }
      const wrote=brain.store(item.key,item.value,edit);
      if(!edit&&wrote)bloom.check(item.key,true);
      key=item.key;
      if(!pending)$('decision').textContent='Теперь можно сравнить два сообщения об одной записанной вещи.';
      const answer=lookup(key)||'Не знаю';
      render(answer,note+(wrote?'Веса изменены.':'Это место уже записано.'),key);
      log(text+' → '+answer);
    }else{
      lastQuestion=text;
      const result=lookup(item.key),answer=result??'Не знаю';
      render(answer,note+(result?'Чтение без изменения весов.':'Недостаточно данных для ответа.'),item.key);
      const mode={score:'Клетки',wide:'Фильтр',raw:'Без проверки'}[$('guard').value];
      log(mode+' · '+text+' → '+answer);
    }
  }
  $('prompt').onsubmit=e=>{e.preventDefault();processText($('message').value);};
  $('ask').onclick=()=>{const q='Куда положили '+key+'?';$('message').value=q;processText(q);};
  $('other').onclick=()=>{const q='Где спрятан красный зонт Анны?';$('message').value=q;processText(q);};
  $('guard').onchange=()=>{
    if(lastQuestion)processText(lastQuestion);
    else render('Задайте вопрос','Новое правило применяется к чтению.');
  };
  $('clear').onclick=reset;
  $('one').oninput=$('two').oninput=cancel;
  $('discuss').onclick=()=>{
    cancel();
    const texts=[$('one').value,$('two').value],items=texts.map(x=>reader.parse(x));
    if(items.some(x=>!x?.value)||items[0].key!==items[1].key||items[0].value===items[1].value){
      $('decision').textContent='Нужны два разных места для одного предмета.';return;
    }
    const subject=items[0].key;
    if(!bloom.check(subject)){
      $('decision').textContent='Сначала запишите предмет «'+subject+'» в верхнем поле.';return;
    }
    if(new Set([...brain.labels,...items.map(x=>x.value)]).size>64){
      $('decision').textContent='Превышен лимит в 64 места.';return;
    }
    key=subject;lastQuestion=null;
    pending=votes.map(v=>Number(v.value)-1);
    const [result]=brain.discuss(pending.map((v,author)=>({text:texts[v],author})));
    const desc=result.value===null?'Не хватило подтверждений.':result.written?'Место исправлено.':'Подтверждено прежнее место.';
    const answer=lookup(key)||'Не знаю';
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
  function add(body,values){
    const tr=body.insertRow();
    for(const v of values)tr.insertCell().textContent=v;
  }
  function study(){
    const layout=$('regime').value,load=layout==='load';
    const rows=load?summarize([report.load],'real'):summarize(report.runs,layout);
    const body=$('study').tBodies[0];
    body.replaceChildren();
    $('sample').textContent=load?'Один поток с 4 096 вещами и 1 024 перемещениями. Для сравнения использован прежний порог. Незнакомые вещи не разбивались по цвету.':
      'Четыре потока по 1 024 вещи. Четверть вещей перемещена. Каждая колонка рассчитана по 4 096 вопросам. В последних двух колонках меньше означает лучше.';
    const names={raw:'Без проверки',score:'Сходство по клеткам',gap:'Отрыв лидера',bloom:'Фильтр Блума · 2 КиБ',wide:'Фильтр Блума · 8 КиБ'};
    for(const [id,name] of Object.entries(names)){
      const {known:k,near:n,other:o}=rows[id];
      add(body,[name,pct(k.correct/k.total),pct((k.total-k.answers)/k.total),
        n?pct(n.answers/n.total):'нет группы',pct(o.answers/o.total)]);
    }
    const a=rows.score;
    const bad=r=>(r.near?.answers??0)+r.other.answers;
    $('finding').textContent='Проверка по клеткам дала '+bad(a)+' ложных ответов вместо '+bad(rows.raw)+
      '. Потеряно верных ответов о знакомых вещах '+(rows.raw.known.correct-a.known.correct)+
      '. У фильтра Блума на 8 КиБ ложных ответов '+bad(rows.wide)+'.';
  }
  const texts={base:'Где зонт?',hidden:'Где спрятан зонт?',put:'Куда положили зонт?',
    mix:'Подскажи, куда перенесли зонт?',suffix:'Где обнаружен зонт?',hard:'Куда ты дел зонт?'};
  for(const [group,text] of Object.entries(texts)){
    const row=[text];
    for(const mode of ['old','plain','full']){
      const k=pooled(report.runs.filter(r=>r.layout==='real').map(r=>r.questions[mode][group].known));
      row.push(pct(k.parsed/k.total));
      if(mode==='full')row.push(pct(k.correct/k.total));
    }
    add($('language').tBodies[0],row);
  }
  $('regime').onchange=study;
  reset();study();
}

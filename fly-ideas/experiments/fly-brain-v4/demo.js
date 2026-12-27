'use strict';
function startDemo({Store,Dialogue,reader,kinds},limits,reports){
  const $=id=>document.getElementById(id);
  const el=(tag,text='',cls='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;return e;};
  const percent=(n,d)=>(100*n/d).toFixed(2).replace('.',',')+'%';
  const cap=s=>s[0].toUpperCase()+s.slice(1);
  const titles={dialogue:'С подтверждением',literal:'Полное совпадение',fields:'Точные поля',edit:'Одна правка',
    grams:'Части слов',real:'Связи MaleCNS',shuffle:'Перемешанные связи',random:'Случайный код'};
  const examples=['Где зонт Анны?','Где синий зоннт Анны?','Куда положили её зонт?','Где красный зонт Анны?','Где синий зонт Марии?'];
  let stores,dialog;
  function button(parent,title,fn){
    const b=el('button',title);b.type='button';b.onclick=fn;parent.append(b);
  }
  function displayRecords(){
    const list=$('records');list.replaceChildren();
    $('count').textContent=String(dialog.count);
    for(let i=dialog.count-1;i>=Math.max(0,dialog.count-6);i--){
      const r=dialog.readRow(i*5),line=el('li');
      line.append(cap(r.key)+' → ',el('b',r.value));
      list.append(line);
    }
    if(dialog.count>6)list.append(el('li','Показаны последние шесть добавленных вещей.'));
  }
  function phrase(r){
    switch(r.status){
      case 'answer':return r.value;
      case 'skip':return 'Без подтверждений';
      case 'confirm':return 'Подтвердите вещь';
      case 'clarify':return cap(r.reason);
      case 'written':return 'Записано';
      case 'edited':return 'Место обновлено';
      case 'invalid':return 'Не удалось разобрать';
      default:return 'Не знаю';
    }
  }
  function render(text,rows){
    const r=rows.dialogue;
    $('last').textContent=text;
    $('answer').textContent=phrase(r);
    $('choices').replaceChildren();
    $('context').textContent=dialog.context?'Имя · '+cap(dialog.context):'Контекст пуст';
    let reason='';
    if(r.status==='answer'){
      reason='Найдена запись «'+r.key+'». ';
      if(r.pronoun)reason+='Владелец взят из предыдущей реплики. ';
      if(!r.exact)reason+='Исправлена удвоенная буква. ';
      if(r.confirmed)reason+='Вы подтвердили название.';
    }else if(r.status==='confirm'){
      reason='Вы имели в виду «'+r.key+'»? Место пока не показываю.';
      for(const s of ['Да','Нет'])button($('choices'),s,()=>send(s));
    }else if(r.status==='clarify'){
      reason=r.choices?'Подходят несколько записей. Выберите полное название.':'Уточните описание в полном вопросе, например «Где зонт Анны?».';
      if(dialog.pending?.subject)reason='Напишите имя в родительном падеже, например «Анны», или задайте полный вопрос.';
      for(const key of r.choices||[])button($('choices'),cap(key),()=>send('Где '+key+'?'));
    }else if(r.status==='written'||r.status==='edited'){
      reason=cap(r.key)+' → '+r.value+'.';
      displayRecords();
    }else if(r.status==='invalid')reason=cap(r.reason)+'.';
    else reason=r.reason==='предложение отклонено'?'Предложение отклонено. Записи остались прежними.':'Для такого описания нет подходящей записи.';
    $('explain').textContent=reason;
    const body=$('answers').tBodies[0];
    body.replaceChildren();
    for(const [id,res] of Object.entries(rows)){
      const tr=body.insertRow();
      tr.insertCell().textContent=titles[id];
      tr.insertCell().textContent=phrase(res);
    }
  }
  function send(text){
    text=text.trim();
    if(!text)return;
    $('message').value='';
    const answerToPrompt=dialog.pending?.status==='confirm'&&/^(да|нет)[.!]?$/iu.test(text);
    const p=reader.parse(text);
    const action=p?.value&&!text.includes('?')&&!/^(где|куда)\s/iu.test(text)?'write':'ask';
    const rows={dialogue:dialog[action](text)};
    for(const [id,db] of Object.entries(stores)){
      if(answerToPrompt)db.context=null;
      rows[id]=answerToPrompt?{status:'skip'}:db[action](text);
    }
    render(text,rows);
  }
  function reset(){
    dialog=new Dialogue(4201);
    stores=Object.fromEntries(kinds.map(k=>[k,new Store(k,4201,limits[k])]));
    send('Синий зонт Анны лежит в шкафу.');
  }
  for(const text of examples)button($('quick'),text,()=>send(text));
  $('prompt').onsubmit=e=>{e.preventDefault();send($('message').value);};
  $('forget').onclick=()=>{
    dialog.clear();
    for(const db of Object.values(stores))db.context=null;
    $('context').textContent='Контекст пуст';
    $('answer').textContent='Контекст очищен';
    $('last').textContent='';
    $('explain').textContent='Записи сохранены. Попробуйте «Куда положили её зонт?».';
    $('choices').replaceChildren();
  };
  $('reset').onclick=reset;
  $('green').onclick=()=>send('Зелёный зонт Анны лежит на кухне.');
  $('maria').onclick=()=>send('Синий зонт Марии лежит в машине.');
  const groups={noise:'Все искажения предмета',exact:'После перемещения',typo:'Одна опечатка',double:'Два искажения',
    short:'Без цвета',shortTypo:'Без цвета и с опечаткой',pronoun:'Местоимение в контексте',
    noContext:'Местоимение без контекста',ambiguous:'Два подходящих цвета',color:'Чужой цвет',
    owner:'Другой владелец без записи',otherOwner:'Другой владелец с записью',novel:'Незнакомый предмет'};
  for(const [k,v] of Object.entries(groups))$('group').add(new Option(v,k));
  function study(){
    const g=$('group').value,selected=g==='noise'?['typo','double','shortTypo']:[g];
    const t=k=>pooled(reports[0],k,selected);
    $('summary').textContent='Основная серия · 4 потока · '+t('edit').total.toLocaleString('ru-RU')+' вопросов для каждого правила.';
    $('hist').replaceChildren();
    for(const id of kinds){
      const s=t(id),line=el('div','','barrow'),track=el('div','','track'),bar=el('div','','bar');
      bar.style.width=100*s.correct/s.total+'%';track.append(bar);
      line.append(titles[id],track,el('small',percent(s.correct,s.total)));
      $('hist').append(line);
    }
    $('finding').textContent=['edit','grams','real'].map(k=>titles[k]+' · '+t(k).correct+' верных, '+t(k).wrong+' ошибочных мест').join(' / ')+'.';
  }
  $('group').onchange=study;
  const body=$('study').tBodies[0];
  for(const g of ['typo','double','shortTypo','short','pronoun','noContext','ambiguous','owner','color','novel']){
    const s=pooled(reports[1],'dialogue',[g]),tr=body.insertRow();
    for(const val of [groups[g],percent(s.correct,s.total),s.confirm+' из '+s.total,s.wrong,percent(s.after,s.total)])
      tr.insertCell().textContent=val;
  }
  reset();study();
}

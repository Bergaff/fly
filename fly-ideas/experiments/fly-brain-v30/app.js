'use strict';
function startApp(Notebook,api,report,perf){
  const $=id=>document.getElementById(id);
  const el=(tag,text,cl)=>{const a=document.createElement(tag);a.textContent=text;if(cl)a.className=cl;return a;};
  const f=(v,d=1)=>v.toFixed(d).replace('.',','),delta=v=>(v>0?'+':'')+f(v,2);
  const storageKey='flybrain.local.notes.3';
  const sample=new Notebook();
  for(const [k,v,aliases] of [
    ['Где лежит запасной ключ от дачи?','В верхнем ящике стола в прихожей.'],
    ['Где лежит запасной ключ от дома?','В синей коробке на полке.'],
    ['Когда следующая встреча по проекту Маяк?','В четверг в полдень.',['Когда собирается команда Маяка?']],
    ['Какой корм покупаем для кота?','С индейкой, в зелёной упаковке.']
  ])sample.remember(k,v,aliases);
  let snapshot=null,persistence=true,locked=false,personal=new Notebook();
  try{
    snapshot=localStorage.getItem(storageKey);
    if(snapshot!==null){
      try{personal=new Notebook(snapshot);}catch{locked=true;}
    }
  }catch{persistence=false;}
  let screen='',current,editing=null,source=null,asked='',pending=null;
  const say=(text,bad=false)=>{$('error').textContent=bad?text:'';$('info').textContent=bad?'':text;};
  function warn(){
    if(screen==='examples'){
      $('sync').textContent='Учебный раздел';
      $('banner').textContent='Здесь можно менять и удалять примеры. После перезагрузки они восстановятся. Свои данные сохраняйте в разделе «Мои записи».';
    }else{
      $('sync').textContent=locked?'Защита от перезаписи':persistence?'Автосохранение в этом браузере':'Только текущий сеанс';
      $('banner').textContent=locked?'Хранилище изменено в другой вкладке или повреждено. Скачайте копию и перезагрузите страницу. Изменения заблокированы.':
        persistence?'Для длительного хранения скачайте JSON. При переносе HTML, смене браузера или очистке данных записи могут стать недоступны.':
        'Браузер не разрешил постоянное хранение. Скачайте JSON до закрытия страницы, иначе изменения пропадут.';
    }
    $('banner').classList.toggle('warn',screen==='personal'&&(!persistence||locked));
  }
  function persist(candidate){
    if(screen==='personal'){
      if(locked)throw Error('Изменения заблокированы. Скачайте копию и перезагрузите страницу.');
      if(persistence){
        const next=candidate.exportJSON();
        try{
          if(localStorage.getItem(storageKey)!==snapshot){locked=true;warn();throw Error('Конфликт сохранения. Сначала скачайте копию.');}
          localStorage.setItem(storageKey,next);snapshot=next;
        }catch(e){
          if(locked)throw e;
          persistence=false;warn();
        }
      }
      personal=candidate;
    }else{
      sample.rows=candidate.rows;sample.used=candidate.used;
    }
    current=screen==='personal'?personal:sample;
  }
  window.addEventListener('storage',e=>{
    if((e.key===storageKey||e.key===null)&&e.newValue!==snapshot){locked=true;warn();}
  });
  function find(value){
    const text=value.trim();
    $('ask').value=text;asked=text;source=null;
    $('answer').classList.remove('warn');$('editHit').hidden=true;$('more').hidden=true;
    $('match').textContent='';$('source').textContent='';$('ranked').replaceChildren();
    if(!text||!current.size){
      $('replyKind').textContent=current.size?'Поиск по записям':'Память пока пуста';
      $('reply').textContent=current.size?'Введите вопрос выше':'Добавьте первую запись';
      $('source').textContent=current.size?'Можно задать вопрос другими словами.':'Укажите вопрос и ответ или загрузите копию JSON.';return;
    }
    let r;
    try{r=current.query(text,$('method').value);}
    catch(e){$('replyKind').textContent='Уточните запрос';$('reply').textContent=e.message;return;}
    $('replyKind').textContent=({exact:'Совпадение после нормировки',similar:'Возможный ответ',ambiguous:'Нужны подробности',low:'Нет подходящей записи'})[r.reason];
    $('reply').textContent=r.answer??(r.reason==='low'?'Не знаю':'Какой вопрос вы имели в виду?');
    if(r.source){
      source=r.source;$('source').append(el('b','Найденный вопрос · '),document.createTextNode(r.candidates[0].matched));
      $('editHit').hidden=false;
    }else{
      $('answer').classList.add('warn');
      $('source').textContent=r.reason==='ambiguous'?'Два ответа слишком близки. Выберите полную формулировку ниже.':'Попробуйте другие слова или добавьте запись.';
    }
    $('match').textContent='Сходство '+f(r.score,3)+' · отрыв '+f(r.gap,3);
    for(const c of r.candidates){
      if(c.score<=0)continue;
      const b=el('button','');b.append(el('span',c.matched),el('b',f(c.score,3)));
      b.onclick=()=>find(c.matched);$('ranked').append(b);
    }
    $('more').hidden=!$('ranked').children.length;
  }
  function list(){
    $('rows').replaceChildren();
    $('count').textContent=current.size+' зап. · '+f(current.bytes/1024)+' из 320 КиБ с кодировщиком';
    $('fill').style.width=100*current.bytes/current.capacity+'%';
    const match=$('filter').value.toLowerCase().trim();
    for(const r of current.entries().reverse()){
      if(match&&![r.key,r.value,...r.aliases].join(' ').toLowerCase().includes(match))continue;
      const div=el('div','','entry'),select=el('button',''),edit=el('button','Изменить','small');
      select.append(el('strong',r.key),el('span',r.value));select.title=r.key;
      select.onclick=()=>find(r.key);edit.onclick=()=>openEditor(r.key);
      div.append(select,edit);$('rows').append(div);
    }
    if(!$('rows').children.length)$('rows').append(el('p',match?'Совпадений нет.':'Здесь появятся вопросы и ответы.','note'));
    $('export').disabled=!current.size&&!locked;
  }
  function discard(){
    return $('editor').hidden||($('key').value===$('key').defaultValue&&$('value').value===$('value').defaultValue&&$('aliases').value===$('aliases').defaultValue)||confirm('Закрыть форму без сохранения изменений?');
  }
  function closeEditor(){
    editing=null;$('aliases').value=$('aliases').defaultValue='';$('editor').hidden=true;$('records').hidden=false;$('add').hidden=false;$('backup').hidden=false;
    $('key').value=$('key').defaultValue='';$('value').value=$('value').defaultValue='';$('listTitle').textContent='Записи';
  }
  function openEditor(key=null){
    if(!discard())return;
    cancelImport();say('');editing=key;
    const r=key?current.get(key):null;
    $('editor').hidden=false;$('records').hidden=true;$('add').hidden=true;$('backup').hidden=true;
    $('listTitle').textContent=r?'Изменить запись':'Новая запись';
    $('key').value=$('key').defaultValue=r?.key??(asked&&!current.get(asked)?asked:'');
    $('aliases').value=$('aliases').defaultValue=r?.aliases.join('\n')??'';
    $('value').value=$('value').defaultValue=r?.value??'';
    $('save').textContent=r?'Сохранить изменения':'Запомнить';$('remove').hidden=!r;
    $(r?'value':'key').focus();
  }
  function done(message,key){
    closeEditor();$('filter').value='';list();find(key);say(message);
  }
  $('editor').onsubmit=e=>{
    e.preventDefault();
    try{
      const k=$('key').value,v=$('value').value,candidate=current.copy();
      const aliases=$('aliases').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
      if(editing)candidate.replace(editing,k,v,aliases);else candidate.remember(k,v,aliases);
      persist(candidate);done(editing?'Ответ заменён.':'Запись добавлена.',k);
    }catch(error){say(error.message,true);}
  };
  $('remove').onclick=()=>{
    if(!editing||!confirm('Удалить запись «'+editing+'»?'))return;
    try{const c=current.copy();c.forget(editing);persist(c);done('Запись удалена.','');}
    catch(e){say(e.message,true);}
  };
  $('cancel').onclick=()=>{if(discard()){closeEditor();say('');}};
  $('add').onclick=()=>openEditor();$('editHit').onclick=()=>openEditor(source);
  $('filter').oninput=list;$('method').onchange=()=>find($('ask').value);
  $('lookup').onsubmit=e=>{e.preventDefault();find($('ask').value);};
  $('export').onclick=()=>{
    const blob=new Blob([locked&&screen==='personal'&&!personal.size&&snapshot?snapshot:current.exportJSON()],{type:'application/json'});
    const link=document.createElement('a');link.href=URL.createObjectURL(blob);
    link.download='FlyBrain-'+screen+'-'+Date.now()+'.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),3000);
  };
  function cancelImport(){pending=null;$('confirmImport').hidden=true;$('file').value='';}
  $('import').onclick=()=>{cancelImport();$('file').click();};
  $('file').onchange=async()=>{
    const file=$('file').files[0],before=current;
    if(!file)return;
    try{
      if(file.size>4194304)throw Error('Файл больше 4 МиБ.');
      const text=await file.text();
      if(before!==current||!$('editor').hidden)return;
      const candidate=current.copy(),n=candidate.merge(text);
      if(!n)throw Error('В файле нет записей.');
      pending={candidate,n};$('confirmImport').hidden=false;
      $('importText').textContent='Будет добавлено записей · '+n+'. Текущие записи сохранятся.';say('');
    }catch(e){cancelImport();say(e.message,true);}
  };
  $('apply').onclick=()=>{
    if(!pending)return;
    try{
      const {candidate,n}=pending;persist(candidate);cancelImport();done('Добавлено записей · '+n,asked);
    }catch(e){say(e.message,true);}
  };
  $('reject').onclick=cancelImport;
  const examples={'Сокращённый вопрос':'Где запасной ключ от дачи?','Опечатка':'Где лежит запасной клю от дачи?',
    'Два варианта':'Где лежит запасной ключ?','Нет ответа':'Где хранится паспорт?','Вариант вручную':'Когда собирается команда Маяка?'};
  for(const [label,text] of Object.entries(examples)){
    const b=el('button',label);b.onclick=()=>find(text);$('presets').append(b);
  }
  function show(id){
    if(screen===id||!discard())return;
    screen=id;cancelImport();closeEditor();say('');
    for(const b of $('switch').children)b.setAttribute('aria-pressed',String(b.id===id));
    $('book').hidden=id==='results';$('research').hidden=id!=='results';
    if(id==='results')return;
    current=id==='personal'?personal:sample;
    $('status').textContent=id==='personal'?'Личная память':'Примеры · отдельная память';
    $('presets').hidden=id!=='examples';$('filter').value='';$('backup').open=false;
    warn();list();find(id==='examples'?Object.values(examples)[0]:'');
  }
  for(const b of $('switch').children)b.onclick=()=>show(b.id);
  show(personal.size||locked?'personal':'examples');
  startReport(report,perf,$,el,f,delta);
}

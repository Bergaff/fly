/* Local, manually annotated observations. No media upload or automatic inference. */
(function (root) {
  'use strict';
  const ACTORS = ['A','B','unknown'], ACTIONS = ['wing_extension','walking','grooming','still','approach','other','uncertain'], VISIBILITY = ['visible','partial','uncertain'], ROLES = ['unknown','demonstrator','observer'];
  const SCHEMA = 'real-fly-observation-v1';
  function validMedia(m) { return m && typeof m.name === 'string' && m.name.length <= 1000 && Number.isSafeInteger(m.size) && m.size >= 0 && Number.isSafeInteger(m.lastModified) && m.lastModified >= 0 && ['video','image'].includes(m.kind); }
  function sameMedia(a,b) { return !!a && !!b && a.name === b.name && a.size === b.size && a.lastModified === b.lastModified && a.kind === b.kind; }
  function validateEvent(e) {
    if (!e || !ACTORS.includes(e.actor) || !ACTIONS.includes(e.action) || !VISIBILITY.includes(e.visibility) || !ROLES.includes(e.role) || !Number.isFinite(e.start) || !Number.isFinite(e.end) || e.start < 0 || e.end < e.start || e.end > 864000 || typeof e.note !== 'string' || e.note.length > 500) throw Error('Проверьте особь, тип события и времена: конец не может быть раньше начала.');
    return {actor:e.actor,action:e.action,visibility:e.visibility,role:e.role,start:e.start,end:e.end,note:e.note};
  }
  function validateProject(raw) {
    if (!raw || raw.schema !== SCHEMA || !validMedia(raw.media) || typeof raw.source !== 'string' || raw.source.length > 2000 || !Array.isArray(raw.events) || raw.events.length > 100000) throw Error('Неверный формат файла разметки.');
    if (raw.fps != null && (!Number.isFinite(raw.fps) || raw.fps < 1 || raw.fps > 1000)) throw Error('Недопустимое значение FPS.');
    const events=raw.events.map(validateEvent); if (raw.media.kind==='image' && events.some(e=>e.start!==0 || e.end!==0 || !['other','uncertain'].includes(e.action))) throw Error('Для фото используйте только «Другое» или «Неясно» и время 0.');
    return {schema:SCHEMA,media:{name:raw.media.name,size:raw.media.size,lastModified:raw.media.lastModified,kind:raw.media.kind},fps:raw.fps ?? null,source:raw.source,events};
  }
  function csvCell(value) { let text = String(value ?? ''); if (/^[\s\u0000-\u001f]*[=+@\-]/.test(text)) text = "'" + text; return '"' + text.replace(/"/g,'""') + '"'; }
  function toCsv(project) {
    const p = validateProject(project), columns=['media_name','media_kind','media_size','media_last_modified','fps','source','actor','role','action','visibility','start_seconds','end_seconds','note'];
    return '\ufeff' + [columns.map(csvCell).join(','), ...p.events.map(e=>[p.media.name,p.media.kind,p.media.size,p.media.lastModified,p.fps,p.source,e.actor,e.role,e.action,e.visibility,e.start,e.end,e.note].map(csvCell).join(','))].join('\r\n')+'\r\n';
  }
  const api={SCHEMA,validateEvent,validateProject,sameMedia,toCsv};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  if (!root.document) return;
  const d=root.document, $=id=>d.getElementById(id), video=$('video'), image=$('image');
  let media=null, selected=null, events=[], objectUrl=null, dirty=false;
  const actionLabels={wing_extension:'раскрытие крыла',walking:'ходьба',grooming:'груминг',still:'неподвижность',approach:'сближение',other:'другое',uncertain:'неясно'};
  function current() { const fps=$('fps').value === '' ? null : $('fps').valueAsNumber; return {schema:SCHEMA,media,fps,source:$('source').value,events}; }
  function warnReplace() { return !dirty || root.confirm('Есть несохранённые изменения. Заменить их без экспорта?'); }
  function setError(message) { $('error').textContent=message; }
  function render() {
    $('count').textContent=String(events.length); const list=$('events'); list.replaceChildren();
    events.forEach((e,index)=>{ const li=d.createElement('li'),line=d.createElement('div'),detail=d.createElement('div'),del=d.createElement('button');
      line.textContent=`${e.start.toFixed(3)}–${e.end.toFixed(3)} с · ${e.actor==='unknown'?'особь неизвестна':'муха '+e.actor} · ${actionLabels[e.action]}`;
      detail.className='muted';detail.textContent=`${e.role} · ${e.visibility}${e.note?' · '+e.note:''}`;
      del.type='button';del.textContent='Удалить';del.setAttribute('aria-label',`Удалить событие ${index+1}`);del.addEventListener('click',()=>{events.splice(index,1);dirty=true;render();});li.append(line,detail,del);list.append(li); });
  }
  function download(content,type,name) { const u=URL.createObjectURL(new Blob([content],{type})),a=d.createElement('a');a.href=u;a.download=name;d.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000); }
  function mediaInfo(file) { const kind=file.type.startsWith('video/')?'video':file.type.startsWith('image/')?'image':null;return {name:file.name,size:file.size,lastModified:file.lastModified,kind}; }
  function showMedia(file) { if(objectUrl) URL.revokeObjectURL(objectUrl);objectUrl=URL.createObjectURL(file);video.pause();video.removeAttribute('src');image.removeAttribute('src');video.hidden=file.type.startsWith('image/');image.hidden=!video.hidden;$('empty').hidden=true;if(video.hidden) image.src=objectUrl; else video.src=objectUrl;selected=mediaInfo(file);$('media-status').textContent=`${file.name} · ${file.size} байт · ${selected.kind==='image'?'изображение':'видео'}`;$('clock').textContent='0.000 с'; }
  $('media-file').addEventListener('change',event=>{ const input=event.target,file=input.files?.[0]; if(!file) return;const info=mediaInfo(file);if(!validMedia(info)) {setError('Выберите поддерживаемое фото или видео.');input.value='';return;}
    if(media && !sameMedia(media,info) && events.length) {setError('Файл не совпадает с разметкой. Сначала экспортируйте её и очистите список.');input.value='';return;}
    if(media && !sameMedia(media,info)) { if(dirty && !warnReplace()) {input.value='';return;} $('source').value='';$('fps').value='';dirty=false; }
    media=info; showMedia(file);setError('');input.value=''; });
  video.addEventListener('timeupdate',()=>{$('clock').textContent=`${video.currentTime.toFixed(3)} с`;});
  function time() { return media?.kind==='video' && selected && Number.isFinite(video.currentTime) ? video.currentTime : 0; }
  function step(sign) { const fps=$('fps').valueAsNumber;if(!selected||selected.kind!=='video'||!Number.isFinite(fps)||fps<1||fps>1000){setError('Выберите видео и укажите FPS от 1 до 1000.');return;} video.pause();video.currentTime=Math.max(0,Math.min(Number.isFinite(video.duration)?video.duration:Infinity,video.currentTime+sign/fps));setError(''); }
  $('back').addEventListener('click',()=>step(-1));$('forward').addEventListener('click',()=>step(1));
  $('mark-start').addEventListener('click',()=>{$('start').value=time().toFixed(3);});$('mark-end').addEventListener('click',()=>{$('end').value=time().toFixed(3);});
  $('event-form').addEventListener('submit',event=>{event.preventDefault();try {if(!media||!selected||!sameMedia(media,selected)) throw Error('Сначала откройте соответствующее фото или видео.');const start=$('start').valueAsNumber,end=$('end').valueAsNumber;if(media.kind==='image'&&(start!==0||end!==0||!['other','uncertain'].includes($('action').value))) throw Error('Для фото выберите «Другое» или «Неясно» и время 0; движение по кадру не устанавливается.');if(media.kind==='video'&&Number.isFinite(video.duration)&&end>video.duration+.001) throw Error('Конец события находится за пределом видео.');events.push(validateEvent({actor:$('actor').value,action:$('action').value,visibility:$('visibility').value,role:$('role').value,start,end,note:$('note').value}));dirty=true;setError('');render();}catch(error){setError(error.message);}});
  $('source').addEventListener('input',()=>{dirty=true;}); $('fps').addEventListener('input',()=>{dirty=true;});
  $('save-json').addEventListener('click',()=>{try {const project=validateProject(current());download(JSON.stringify(project,null,2),'application/json','fly-observations.json');dirty=false;setError('');}catch(error){setError(error.message);}});
  $('save-csv').addEventListener('click',()=>{try {download(toCsv(current()),'text/csv;charset=utf-8','fly-observations.csv');setError('');}catch(error){setError(error.message);}});
  $('clear').addEventListener('click',()=>{if(events.length&&!root.confirm('Удалить все отметки? Сначала сохраните JSON.'))return;events=[];dirty=true;render();});
  $('import-json').addEventListener('change',async event=>{const input=event.target,file=input.files?.[0];input.value='';if(!file||!warnReplace())return;try {if(file.size>10*1024*1024)throw Error('JSON слишком большой (максимум 10 МБ).');const project=validateProject(JSON.parse(await file.text()));if(selected&&!sameMedia(selected,project.media))throw Error('Выбранный файл не совпадает с файлом в разметке. Сначала обновите страницу и импортируйте JSON.');media=project.media;events=project.events;$('source').value=project.source;$('fps').value=project.fps ?? '';dirty=false;render();$('media-status').textContent=selected?`Открыт: ${selected.name}`:`Разметка загружена. Выберите исходный файл: ${media.name}`;setError('');}catch(error){setError(error.message||'Не удалось открыть JSON.');}});
  root.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
})(typeof window !== 'undefined' ? window : globalThis);

const $=id=>document.getElementById(id);
const fmt=(n,d=2)=>n.toFixed(d).replace('.',',');
const sign=n=>(n>0?'+':'')+fmt(n);
const labels=['Квадрат','Треугольник','Крест','Плюс'];
const buttons=[...document.querySelectorAll('nav button')];
for(const b of buttons)b.onclick=()=>{
  for(const a of buttons){
    $(a.dataset.tab).hidden=b!==a;
    a.setAttribute('aria-pressed',String(b===a));
  }
};
buttons[0].click();
const pad=$('pad');
let pixels=netFactory.pattern(1),network,pen=null;
function paint(canvas,x,grid){
  const c=canvas.getContext('2d'),s=canvas.width/16;
  c.clearRect(0,0,canvas.width,canvas.height);
  x.forEach((v,i)=>{
    c.fillStyle=v?'#006554':'#f1f3eb';
    c.fillRect(i%16*s,Math.floor(i/16)*s,s-(grid?2:0),s-(grid?2:0));
  });
}
function inspect(){
  paint(pad,pixels,true);
  const a=network.predict(pixels);
  $('guess').textContent=!a.ids.length?'Нарисуйте знак':a.guess===null?'Нужен первый пример':labels[a.guess];
  $('width').textContent=a.ids.length+' из 3 715';
  $('teach').disabled=!a.ids.length;
  const c=$('cells').getContext('2d'),on=new Set(a.ids);
  c.clearRect(0,0,1240,240);
  for(let i=0;i<3715;i++){
    const lit=on.has(i);
    c.fillStyle=lit?'#00594c':'#b1c6b8';
    const offset=lit?0:2;
    c.fillRect(i%155*8+offset,Math.floor(i/155)*10+offset,lit?8:3,lit?9:4);
  }
}
function select(x,label){
  pixels=x.slice();$('target').value=String(label);inspect();
}
function render(){
  inspect();
  const last=network.last;
  $('size').textContent=network.buffer.length+' / 32';
  $('last').textContent=last?'Шаг '+network.count+'. Повторён №'+last.replay.seq+'. '+
    (!last.dropped?'Запись добавлена.':last.dropped===last.added?'Новую запись не сохранили.':'Удалён №'+last.dropped.seq+'.'):'Записей пока нет.';
  $('buffer').replaceChildren();
  for(const row of network.buffer){
    const button=document.createElement('button'),mini=document.createElement('canvas');
    mini.width=mini.height=64;
    paint(mini,row.pixels,false);
    button.title='№'+row.seq+' · '+labels[row.label]+' · клеток '+row.ids.length;
    button.setAttribute('aria-label',button.title);
    button.className=row===last.added?'new':row===last.replay?'replay':'';
    button.append(mini);button.onclick=()=>select(row.pixels,row.label);
    $('buffer').append(button);
  }
}
function start(preload){
  if(network&&network.count&& !confirm('Сбросить текущие веса и буфер?'))return;
  network=netFactory.model();
  if(preload)for(let i=0;i<12;i++)for(let j=0;j<4;j++)network.teach(netFactory.pattern(j,i),j);
  $('message').textContent=preload?'Обучено на 48 примерах. Попробуйте свой рисунок.':'Память пуста. Покажите несколько разных знаков.';
  pixels=preload?netFactory.pattern(1):Array(256).fill(0);
  $('target').value='1';
  render();
}
for(let j=0;j<4;j++){
  const b=document.createElement('button');
  b.textContent=['□','△','×','+'][j];b.title=labels[j];b.setAttribute('aria-label',labels[j]);
  b.onclick=()=>select(netFactory.pattern(j),j);
  $('stamps').append(b);
  $('target').add(new Option(labels[j],j));
}
function draw(e){
  const b=pad.getBoundingClientRect();
  const point=[(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height].map(v=>Math.max(0,Math.min(15,Math.floor(v*16))));
  const from=pen||point,dx=point[0]-from[0],dy=point[1]-from[1],steps=Math.max(1,Math.abs(dx),Math.abs(dy));
  for(let i=0;i<=steps;i++)pixels[Math.round(from[1]+dy*i/steps)*16+Math.round(from[0]+dx*i/steps)]=1;
  pen=point;inspect();
}
pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);pen=null;draw(e);};
pad.onpointermove=e=>{if(pen&&pad.hasPointerCapture(e.pointerId))draw(e);};
pad.onpointerup=pad.onlostpointercapture=pad.onpointercancel=()=>{pen=null;};
$('clear').onclick=()=>{pixels.fill(0);inspect();};
$('zero').onclick=()=>start(false);$('restart').onclick=()=>start(true);
$('teach').onclick=()=>{
  const guess=network.predict(pixels).guess;
  const last=network.teach(pixels,Number($('target').value));
  $('message').textContent='До обучения — '+(labels[guess]||'без ответа')+'. Показан класс «'+labels[last.added.label]+'». Клеток в этом шаге — '+last.added.ids.length+', в следующем — '+last.next+'.';
  render();
};
start(true);

const domains={pen:'Координаты пера',letter:'Буквы',har:'Движения',mfeat:'Цифры на картах',segment:'Фрагменты фотографий'};
const methods={'000':'16 · обычный повтор','001':'16 · замена похожих','010':'16 · трудный повтор','011':'16 · трудный + замена','100':'Выбор числа клеток','101':'Число + замена','110':'Число + трудный повтор','111':'Все три механизма',k8:'8 · обычный повтор',k32:'32 · обычный повтор',k64:'64 · обычный повтор',current:'Текущий дважды',fifo:'Очередь FIFO',random_drop:'Баланс без сходства',rewired:'Все три · перестановка'};
function menu(parent,id,name,values,fn){
  const label=document.createElement('label'),select=document.createElement('select');
  label.textContent=name;select.id=id;
  for(const [k,v] of Object.entries(values))select.add(new Option(v,k));
  select.onchange=fn;label.append(select);$(parent).append(label);
}
const modes={balanced:'Обычные · 20 и 20',skew:'Дисбаланс · 24 и 8'};
menu('filters','mode','Примеров в паре',modes,show);
menu('filters','domain','Набор',{overall:'Все пять поровну',...domains},show);
menu('streams','flow','Примеров в паре',modes,journal);
menu('streams','source','Набор',domains,journal);
const primary=studyData.balanced.effects.primary;
const sentence='Основная серия. Все механизмы против обычного повтора при 16 клетках — '+sign(primary.final.mean)+' п. п. Интервал 95% от '+sign(primary.final.ci[0])+' до '+sign(primary.final.ci[1])+'. ';
$('verdict').textContent=sentence+(studyData.pass?'Критерий улучшения выполнен.':'Заранее заданный критерий улучшения не выполнен.')+' Требовались выигрыш от 2 п. п., положительная нижняя граница, прирост на обоих новых наборах и увеличение потери старых классов не более чем на 1 п. п.';
$('verdict').classList.toggle('warn',!studyData.pass);
function show(){
  const mode=$('mode').value,d=$('domain').value;
  const data=studyData[mode],table=data.tables[d],keys=Object.keys(table);
  $('rare').textContent=mode==='skew'?'Редкие, %':'Вторые, %';
  $('results').replaceChildren();
  for(const k of keys.sort((a,b)=>table[b].final-table[a].final)){
    const row=$('results').insertRow(),v=table[k];
    if(k==='111')row.className='chosen';
    row.insertCell().textContent=methods[k];
    const track=document.createElement('div'),bar=document.createElement('b');
    track.className='track';bar.style.width=v.final+'%';track.append(bar);row.insertCell().append(track);
    for(const n of [v.final,v.loss,v.latest,v.second,v.width,studyData.medians[mode][d][k]])row.insertCell().textContent=fmt(n);
  }
  $('effects').replaceChildren();
  for(const [key,name] of Object.entries({primary:'Полная модель против 16',width:'Выбор числа активных клеток',hard:'Повтор трудных примеров',balance:'Замена похожих примеров',replay:'Повтор прошлого против текущего',similarity:'Учет сходства при равном балансе',wiring:'Исходные связи против перестановки'})){
    const r=data.effects[key].final,eff=d==='overall'?r:r.domains[d];
    const row=$('effects').insertRow();
    for(const item of [name,sign(eff.mean),sign(eff.ci[0])+' … '+sign(eff.ci[1])])row.insertCell().textContent=item;
  }
}
function journal(){
  const {events,seed}=studyData.examples[$('source').value+'_'+$('flow').value];
  $('steps').max=events.length;
  const n=Number($('steps').value);
  $('prev').disabled=n===1;$('next').disabled=n===events.length;
  $('counter').textContent='Шаг '+n+' из '+events.length+' · запуск '+seed;
  const saved=new Set();
  $('kplot').replaceChildren();
  events.forEach((ev,i)=>{
    const col=document.createElement('i');
    col.style.height=ev[1]/64*100+'%';if(i===n-1)col.className='active';
    $('kplot').append(col);
    if(i<n){saved.add(i);if(ev[3]!==null)saved.delete(ev[3]);}
  });
  const [label,k,repeat,drop,next]=events[n-1];
  $('decision').textContent='Класс '+(label+1)+'. Активных клеток — '+k+'. '+(repeat===null?'Первый пример показан дважды. ':'Повторён №'+(repeat+1)+'. ')+
    (drop===null?'Запись добавлена.':drop===n-1?'Новая запись отклонена.':'Удалён №'+(drop+1)+'.')+' На следующий шаг выбрано клеток — '+next+'.';
  $('tokens').replaceChildren();
  for(const id of saved){
    const box=document.createElement('div');
    box.textContent='№'+(id+1)+' · К'+(events[id][0]+1);
    box.className=id===n-1?'new':id===repeat?'replay':'';
    $('tokens').append(box);
  }
}
$('steps').oninput=journal;
$('prev').onclick=()=>{$('steps').stepDown();journal();};
$('next').onclick=()=>{$('steps').stepUp();journal();};
show();journal();

const follow=studyData.followup;
for(const [key,name] of [['000','Случайный · 16'],['k64','Случайный · 64'],['h8','Трудный · 8'],['010','Трудный · 16'],['h32','Трудный · 32'],['h64','Трудный · 64'],['110','Трудный · адаптивно']]){
  const row=$('followup').insertRow();
  for(const item of [name,fmt(follow.final.means[key]),fmt(follow.loss.means[key])])row.insertCell().textContent=item;
}
const effect=follow.final['110-h64'];
$('extraNote').textContent='При повторе трудных примеров адаптивный выбор против 64 клеток дал '+sign(effect.mean)+' п. п. Интервал 95% от '+sign(effect.ci[0])+' до '+sign(effect.ci[1])+'. При фиксированных 64 клетках выбор трудного примера вместо случайного дал '+sign(follow.final['h64-k64'].mean)+' п. п.';

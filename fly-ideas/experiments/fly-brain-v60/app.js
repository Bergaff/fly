'use strict';
const $=id=>document.getElementById(id);
const fmt=(n,d=2)=>n.toFixed(d).replace('.',',');
const sign=n=>(n>0?'+':'')+fmt(n);
const pct=n=>fmt(n)+'%';
const ci=r=>'['+sign(r.ci[0])+' … '+sign(r.ci[1])+']';
const labels={pen:'Координаты пера',letter:'Буквы',har:'Движения',mfeat:'Цифры на картах',segment:'Участки фотографий',isolet:'Голоса · ISOLET'};
const names={instant:'Сразу',sleep:'В паузе',short:'Через 8 примеров',mixed:'Смешанный',locked:'Те же позже',twice:'Текущий дважды',
  instant_uniform:'Сразу · случайно',sleep_uniform:'В паузе · случайно',instant_rise:'Сразу · рост ошибки',sleep_rise:'В паузе · рост ошибки',
  swap_instant:'Сразу · перестановка',swap_sleep:'В паузе · перестановка'};
const tabs=[...document.querySelectorAll('nav button')];
function menu(parent,id,name,values,fn){
  const label=document.createElement('label'),select=document.createElement('select');
  label.textContent=name;select.id=id;
  for(const [k,v] of Object.entries(values))select.add(new Option(v,k));
  select.onchange=fn;label.append(select);$(parent).append(label);
}
function range(id,v){
  $(id).textContent=sign(v)+' п. п.';
  $(id).classList.toggle('down',v<0);
}
function graph(v){
  const values=[v.prior,v.oldPre,v.oldHalf,v.oldPost];
  const canvas=document.createElementNS('http://www.w3.org/2000/svg','svg');
  canvas.setAttribute('viewBox','0 0 600 282');
  canvas.setAttribute('role','img');
  const stages=['До урока','До паузы','Середина','После'];
  canvas.setAttribute('aria-label',stages.map((s,i)=>s+' '+pct(values[i])).join(', '));
  function node(tag,attrs,label=''){
    const el=document.createElementNS(canvas.namespaceURI,tag);
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
    el.textContent=label;canvas.append(el);
  }
  const pos=i=>83+i*145, y=v=>226-1.91*v;
  node('rect',{x:pos(1),y:15,width:332,height:211,fill:'#e4eee6'});
  for(const n of [0,25,50,75,100]){
    node('line',{x1:42,y1:y(n),x2:576,y2:y(n),stroke:'#bdcec6'});
    node('text',{x:33,y:y(n)+5,'text-anchor':'end',fill:'#486264','font-size':16},String(n));
  }
  for(let i=1;i<4;i++){
    node('line',{x1:pos(i-1),y1:y(values[i-1]),x2:pos(i),y2:y(values[i]),stroke:i===1?'#a74620':'#006554','stroke-width':3.5});
  }
  values.forEach((v,i)=>{
    const col=i===1?'#a74620':'#006554';
    node('circle',{cx:pos(i),cy:y(v),r:6,fill:col});
    node('text',{x:pos(i),y:y(v)-15,'text-anchor':'middle',fill:'#172e32','font-weight':640,'font-size':19},fmt(v,1)+'%');
    node('text',{x:pos(i),y:255,'text-anchor':'middle',fill:'#486264','font-size':18},stages[i]);
  });
  $('plot').replaceChildren(canvas);
}
function render(){
  const m=$('mode').value,d=$('domain').value,study=data[m],table=study.tables[d];
  const value=key=>{
    const v=study.effects[key].final;
    return d==='overall'?v:v.domains[d];
  };
  const diff=value('sleep-instant');
  $('direct').textContent=pct(table.instant.final);$('delayed').textContent=pct(table.sleep.final);
  range('delta',diff.mean);range('gain',table.sleep.restored);range('locked',value('locked-instant').mean);
  const runs=(d==='overall'?6:1)*(m==='balanced'?48:24);
  $('interval').textContent='Итоговая точность после равного числа обновлений. Потоков — '+runs+'. Парный интервал 95% для разницы '+ci(diff)+' п. п.';
  graph(table.sleep);
  $('rare').textContent=m==='skew'?'Редкие, %':'Вторые, %';
  $('results').replaceChildren();
  for(const key of Object.keys(names).sort((a,b)=>table[b].final-table[a].final)){
    const row=$('results').insertRow(),v=table[key];
    if(key==='sleep'||key==='instant')row.className='chosen';
    row.insertCell().textContent=names[key];
    const track=document.createElement('div'),bar=document.createElement('b');
    track.className='track';bar.style.width=v.final+'%';track.append(bar);row.insertCell().append(track);
    for(const n of [v.final,v.old,v.latest,v.second,v.distinct,data.medians[m][d][key]])row.insertCell().textContent=fmt(n);
  }
  $('effects').replaceChildren();
  for(const key in study.effects){
    const row=$('effects').insertRow(),r=value(key);
    row.insertCell().textContent=key.split('-').map(x=>names[x]).join(' − ');
    row.insertCell().textContent=sign(r.mean);
    row.insertCell().textContent=ci(r);
  }
  if(!$('journal').hidden)resetJournal();
}
function resetJournal(){
  const m=$('mode').value,d=$('domain').value;
  const demo=data.examples[d+'_'+m];
  $('lesson').replaceChildren();
  for(let i=0;i<demo.phases.sleep.length;i++)$('lesson').add(new Option('Урок '+(i+1),i));
  $('lesson').value='1';$('steps').value='1';journal();
}
function journal(){
  const d=$('domain').value,m=$('mode').value;
  const a=data.examples[d+'_'+m],k=$('schedule').value,i=Number($('lesson').value);
  const count=m==='balanced'?40:32,start=i*count;
  $('steps').max=count;
  const n=Number($('steps').value),sub=a[k].slice(start,start+count);
  $('counter').textContent='Запуск '+a.seed+' · повтор '+n+' из '+count;
  $('prev').disabled=n===1;$('next').disabled=n===count;
  $('heat').replaceChildren();
  const id=sub[n-1];
  sub.forEach((v,j)=>{
    const b=document.createElement('button');
    b.textContent='№'+(v+1);b.className=v>=start?'recent':'';
    b.setAttribute('aria-pressed',String(j===n-1));
    b.setAttribute('aria-label','Повтор '+(j+1)+', пример '+(v+1));
    b.onclick=()=>{$('steps').value=j+1;journal();$('heat').children[j].focus();};
    $('heat').append(b);
  });
  $('decision').textContent='Запись №'+(id+1)+' из урока '+(1+Math.floor(id/count))+'. За всю паузу она выбрана '+sub.filter(v=>v===id).length+' раз. Всего разных записей — '+new Set(sub).size+'. Повторов из прошлых уроков — '+sub.filter(v=>v<start).length+' из '+count+'.';
  $('checks').replaceChildren();
  const stages=a.phases[k][i];
  for(const [name,fn] of [['Прежние',x=>x.slice(0,-2)],['Новые',x=>x.slice(-2)],['Все',x=>x]]){
    const row=$('checks').insertRow();row.insertCell().textContent=name;
    for(const values of stages.slice(0,3)){
      const arr=fn(values);
      row.insertCell().textContent=arr.length?pct(arr.reduce((s,v)=>s+v,0)*100/(arr.length*32)):'—';
    }
  }
}
menu('filters','mode','Примеров в каждой паре',{balanced:'По 20 · основная серия',skew:'24 и 8 · дисбаланс'},render);
menu('filters','domain','Набор данных',{overall:'Все шесть поровну',...labels},render);
menu('controls','lesson','Этап',{},()=>{$('steps').value='1';journal();});
menu('controls','schedule','Расписание',{sleep:names.sleep,locked:names.locked,sleep_uniform:names.sleep_uniform,sleep_rise:names.sleep_rise},journal);
$('steps').oninput=journal;
$('prev').onclick=()=>{$('steps').stepDown();journal();};
$('next').onclick=()=>{$('steps').stepUp();journal();};
const r=data.balanced.effects['sleep-instant'].final;
$('verdict').textContent='Основная серия по всем шести задачам. Разница '+sign(r.mean)+' п. п. Выполнено условий — '+Object.values(data.criteria).filter(Boolean).length+' из 4. '+(data.pass?'Общий критерий выполнен.':'Общий критерий не выполнен.');
$('verdict').classList.toggle('warn',!data.pass);
let prior='overall';
for(const b of tabs)b.onclick=()=>{
  const moving=b.dataset.tab==='journal',was=!$('journal').hidden,field=$('domain');
  if(moving&&!was){prior=field.value;if(prior==='overall')field.value='pen';}
  if(!moving&&was&&prior==='overall')field.value=prior;
  field.options[0].disabled=moving;
  for(const a of tabs){
    $(a.dataset.tab).hidden=b!==a;
    a.setAttribute('aria-pressed',String(b===a));
  }
  render();
};
tabs[0].click();

"""Generate a self-contained offline reader from the saved aggregate data."""
import base64
import csv
import gzip
import json
from pathlib import Path


def build(root):
    series = []
    for name in ('primary','extension'):
        summary=json.loads((root/name/'summary.json').read_text())
        with gzip.open(root/name/'cells.csv.gz','rt',encoding='utf8') as f:
            cells={r['body_id']:[r['type'],*[int(r[k]) for k in
                ('eligible','observe','command','weak','strict','qualified_strict')]]
                for r in csv.DictReader(f)}
        series.append(dict(status=summary['status'],best=summary['best_training'],
                           cells=cells))
    raw=json.dumps(series,ensure_ascii=False,separators=(',',':')).encode('utf8')
    data=base64.b64encode(gzip.compress(raw,mtime=0)).decode()
    (root/'view.html').write_text(PAGE.replace('PACKED_RESULT',data),encoding='utf8')


PAGE="""<!doctype html><html lang="ru"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MaleCNS · Проверка песни</title>
<style>
body{max-width:850px;margin:4vh auto;padding:0 18px;font:16px/1.5 system-ui;color:#18323a;background:#faf9f3}
h1,h2{line-height:1.2}input,button,select{font:inherit;background:inherit;color:inherit;padding:5px;border:1px solid #6d8485}
button{color:#fff;background:#155956;cursor:pointer}canvas{width:100%}strong{color:#a44014}
td,th{text-align:right;padding:8px 10px;border-bottom:1px solid #bdc9c4}th:first-child,td:first-child{text-align:left}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}p{max-width:75ch}section{overflow:auto}
</style>
<h1>Песня самца · MaleCNS</h1>
<p>Поиск по 164 587 узлам модели. Выберите серию и введите номер клетки из MaleCNS.</p>
<form><select id="mode" aria-label="Серия"><option>Основная</option><option>Дополнительная</option></select>
<input id="cell" aria-label="bodyId" inputmode="numeric" value="16767" size="11"> <button>Показать</button></form>
<p id="status">Загрузка таблиц. Для просмотра нужен современный браузер с поддержкой DecompressionStream.</p>
<h2 id="title"></h2><section><table id="readout"></table></section>
<p>Первые два числа показывают, в скольких полных прогонах клетка дала хотя бы один спайк. Для двойного ответа нужно минимум два спайка в каждом режиме. Избирательность также требует преимущества перед контрольными стимулами.</p>
<h2>Калибровка группы pC2l</h2>
<p>Тёмная линия показывает опубликованные данные LJ самцов, считанные с рисунка 3F Deutsch и соавт. <strong>Рыжая линия</strong> показывает суммарный ответ модели с наименьшей ошибкой на калибровке среди точек с достаточной активностью. Обе кривые поделены на собственное значение при 36 мс.</p>
<canvas id="graph" width="840" height="280"></canvas>
<p id="curve"></p>
<p>Сравниваются форма кальциевого сигнала группы и число спайков в модели. Двигательный вход имитирует команду пения. Наличие или отсутствие зеркальных нейронов у живых мух остаётся открытым вопросом.</p>
<script>
const el=id=>document.getElementById(id)
async function init(){
 const bytes=Uint8Array.from(atob('PACKED_RESULT'),s=>s.charCodeAt(0))
 const result=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
 function update(){
 const d=result[el('mode').selectedIndex],id=el('cell').value.trim(),a=d.cells[id]
 el('status').textContent='Из 2 048 наборов завершили все условия '+d.status.complete+'. Пригодны после проверки калибровки и моторного выхода '+d.status.qualified+'.'
 el('title').textContent=Array.isArray(a)?(a[0]||'Тип не указан')+' · '+id:'Такого номера в графе нет'
 const table=el('readout')
 table.replaceChildren()
 if(Array.isArray(a)){
 if(!a[1])el('title').textContent+=' · исключён из отбора'
 else ['Слуховой вход, 36 мс','Команда пения','Двойной ответ','Избирательный ответ','Избирательный ответ после проверки модели'].forEach((text,i)=>{
 const row=table.insertRow();row.insertCell().textContent=text
 const total=i===4?d.status.qualified:d.status.complete
 row.insertCell().textContent=total?a[i+2]+' из '+total:'Недостаточно данных'
 })
 }
 const c=el('graph').getContext('2d'), best=d.best[0]
 c.clearRect(0,0,840,280)
 if(!best)return
 c.font='18px system-ui';c.fillStyle='#193744'
 const bins=[16,36,56,76,96], scale=Math.max(1.2,...best.counts.map(x=>x/best.counts[0]))
 for(let i=0;i<5;i++){
 const x=88+i*170;c.fillText(bins[i]+' мс',x-24,260)
 c.strokeStyle='#c9d2cd';c.beginPath();c.moveTo(x,18);c.lineTo(x,230);c.stroke()
 }
 for(let value of [0,.5,1]) c.fillText(value,15,230-value*202/scale)
 for(const [k,series] of [[.57,.17,.24,.60,.31],best.counts].entries()){
 c.fillStyle=c.strokeStyle=k?'#a44014':'#193744';c.beginPath();c.lineWidth=3
 const pts=[1,0,3,2,4].map((j,i)=>[88+i*170,230-series[j]/series[0]*202/scale])
 pts.forEach(p=>c.lineTo(...p));c.stroke()
 pts.forEach(p=>{c.beginPath();c.arc(...p,5,0,Math.PI*2);c.fill()})
 }
 el('curve').textContent='Набор '+best.index+'. Средняя ошибка отношений на 16 и 76 мс '+best.train.toFixed(3)+', на отложенных 56 и 96 мс '+best.test.toFixed(3)+'.'
 }
 document.querySelector('form').onsubmit=e=>{e.preventDefault();update()}
 el('mode').onchange=update;update()
}
init().catch(()=>el('status').textContent='Ошибка чтения данных. Откройте скачанный HTML в новой версии Chrome или Edge.')
</script></html>"""

if __name__=='__main__':
    build(Path(__file__).parent)

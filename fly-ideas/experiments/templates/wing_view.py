"""Generate an offline reader from the saved numerical results."""
import json
from pathlib import Path
import sys


def render(path):
    data = json.loads(path.read_text(encoding="utf8"))
    for run in data:
        del run["errors"]
    path.with_suffix(".html").write_text(PAGE.replace("DATA_HERE", json.dumps(data)), encoding="utf8")


PAGE = """<!doctype html><html lang="ru"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Крылья | Память</title>
<style>
body{background:#f5f4ee;color:#192e31;font:16px/1.5 system-ui;max-width:880px;margin:4vh auto;padding:0 16px}
select,button{padding:7px;background:inherit;color:inherit;font:inherit;border:1px solid #79918e}
button[aria-pressed=true]{background:#184e4b;color:#fafaf2}canvas{width:100%}
table{width:100%;border-collapse:collapse;font:14px monospace}td,th{text-align:right;border-bottom:1px solid #bbc6be;padding:6px}
td:first-child,th:first-child{text-align:left}section{overflow:auto}b{color:#a44920}
</style>
<h1>Крылья и память</h1>
<p>Записи цифровой модели · 16 кадров · 2 угла. Выберите запуск и шаг перезаписи.</p>
<select aria-label="Запуск" id="seed"></select>
<button>A · открыть левое</button> <button>B · закрыть правое</button> <button>A · снова</button>
<p>Тёмная линия показывает заданный угол, <b>рыжая</b> показывает прогноз по памяти. Шкала от 0 до 1,3 рад.</p>
<canvas width="880" height="242" id="plot"></canvas>
<h2>Отклики на четыре действия</h2>
<p>Для каждой единицы верхняя строка показывает наблюдение, нижняя показывает моторную команду. Цвет отмечает максимум строки. Знак × отмечает неподтверждённую пару.</p>
<section><table><thead><tr><th>Отбор</th><th>№</th><th>Л открыть</th><th>Л закрыть</th><th>П открыть</th><th>П закрыть</th></tr></thead><tbody id="rows"></tbody></table></section>
<p>Просмотр сохранённых расчётов. Общий выход сети обучался по углам. Физика тела и активность живых клеток здесь не моделируются.</p>
<script>
const runs=DATA_HERE, sel=document.querySelector('#seed'), ctx=document.querySelector('canvas').getContext('2d'),
buttons=[...document.querySelectorAll('button')], names=['Л открыть','Л закрыть','П открыть','П закрыть']
runs.forEach(r=>sel.add(new Option(r.seed)))
let step=0
function draw(){
 const r=runs[sel.selectedIndex]
 buttons.forEach((b,i)=>b.setAttribute('aria-pressed',i===step))
 ctx.clearRect(0,0,880,242)
 for(let j=0;j<2;j++){
  const x=12+j*440
  ctx.fillStyle='#192e31';ctx.font='20px system-ui';ctx.fillText(j?'Правое':'Левое',x,25)
  ctx.strokeStyle='#bbc6be';ctx.strokeRect(x,40,405,182)
  for(const [k,line] of [r.targets[step%2],r.replay[step]].entries()){
   ctx.beginPath();ctx.strokeStyle=k?'#b84c1f':'#192e31';ctx.lineWidth=k?3:2
   line.forEach((p,i)=>ctx.lineTo(x+i*27,222-p[j]*140));ctx.stroke()
  }
 }
 document.querySelector('#rows').innerHTML=Object.values(r.units).map((group,a)=>group.map(u=>u.means.map((m,i)=>
 '<tr><td>'+(i?'команда':names[a])+'</td><td>'+u.id+(u.confirmed?'':' ×')+'</td>'+
 m.map(v=>'<td style="background:'+(v===Math.max(...m)?'#bbd8ce':'inherit')+'">'+v.toFixed(3)+'</td>').join('')+'</tr>').join('')).join('')).join('')
}
buttons.forEach((b,i)=>b.onclick=()=>{step=i;draw()})
sel.onchange=draw;draw()
</script></html>"""

if __name__ == "__main__":
    render(Path(sys.argv[1]))

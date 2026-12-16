"""Recreate the comparison figure from the reported aggregate values."""
import json
from pathlib import Path
import matplotlib.pyplot as plt
import numpy as np


def data(name):
    return json.loads(Path(name+'.json').read_text())


obs=data('audit')
sc=data('direct')['scores']
dark='#153942'
teal='#087667'
rust='#b84e24'
grey='#64747e'
plt.rcParams.update({'text.color':dark,'axes.labelcolor':dark,'axes.edgecolor':'#b9c9c8',
    'axes.spines.right':False,'axes.spines.top':False,'xtick.color':grey,'ytick.color':grey,
    'font.size':10,'axes.titleweight':'bold','axes.titlepad':14})
fig,(a,b)=plt.subplots(1,2,figsize=(11.8,4.7))
fig.subplots_adjust(left=.075,right=.965,wspace=.31,top=.76,bottom=.21)
fig.text(.032,.92,'Как меняется слуховой ответ при разном интервале между импульсами',fontsize=16,weight='bold')
for ax in (a,b):
    ax.grid(axis='y',color='#dfe6e4',linewidth=.65)
    ax.set_xlabel('Интервал, мс')
    ax.set_axisbelow(True)
a.set_title('vPN1  /  40 импульсов',loc='left')
ipi=obs['intervals']
a.plot(ipi,obs['fig6L'],color=teal,lw=2.3,label='Самцы, среднее по рис. 6L')
a.plot(ipi,obs['mean_peaks'],color=dark,marker='o',ms=4,ls='none',label='Среднее по тепловой карте')
a.plot(ipi,sc['peak_40']['prediction'],color=rust,marker='.',lw=1.8,label='Модель прямых связей')
a.set_xticks(ipi)
a.set_ylim(0,1.05)
a.set_ylabel('Нормированный пик')
a.legend(loc='lower right',frameon=False,fontsize=9)
b.set_title('LJ  /  Условия содержания самцов',loc='left')
x=[16,36,56,76,96]
for k,label,color in [('6B_single','Поодиночке',teal),('6B_group','В группе',dark)]:
    b.plot(x,obs['Deutsch'][k]['normalized_target'],color=color,marker='o',ms=4,lw=2,label=label)
b.plot(x,np.array([1,6,1,1,1])/6,'--',color=rust,lw=2,label='Прежний набор №1810')
b.set_ylabel('Ответ относительно 36 мс')
b.set_xticks(x)
b.set_ylim(-.04,1.18)
b.legend(loc='upper right',frameon=False,fontsize=9)
fig.text(.034,.04,'Слева — Zhou и соавт. (2015), справа — Deutsch и соавт. (2019), рис. 6B. Значения считаны с графиков. Разные группы клеток и шкалы.',fontsize=9)
fig.savefig('hearing.png',dpi=166)

ext=data('extended')
fig,ax=plt.subplots(figsize=(10.4,4.2))
fig.subplots_adjust(left=.085,right=.67,top=.76,bottom=.22)
fig.text(.032,.90,'Как торможение влияет на слуховой ответ в модели №1138',fontsize=15,weight='bold')
ax.set_axisbelow(True)
ax.grid(axis='y',color='#dfe6e4',linewidth=.65)
ax.set_xticks(ipi)
ax.set_ylim(0,1.08)
ax.set_xlabel('Интервал, мс')
ax.set_ylabel('Нормированный пик vPN1')
for curve,label,color,style in [
    (data('stable')['local'],'Только прямой путь',teal,'-'),
    (ext['baseline'],'Полный граф',rust,'-'),
    (ext['comparisons']['SAD021_a'],'Отключён вход от SAD021_a','#805392','--'),
    (ext['comparisons']['all'],'Отключены все прямые\nтормозные входы к vPN1','#a77712','--')]:
    ax.plot(ipi,curve['prediction'],lw=2,ls=style,color=color,label=label)
ax.plot(ipi,obs['mean_peaks'],'o',ms=5,color=dark,label='Среднее по 10 самцам')
ax.legend(loc='center left',bbox_to_anchor=(1.03,.5),frameon=False,fontsize=10,labelspacing=1.1)
fig.text(.035,.035,'Источник измерений — Zhou и соавт. (2015). Все 80 прогонов завершены в каждом режиме. Масштаб прогноза фиксирован.',fontsize=9)
fig.savefig('transfer.png',dpi=166)

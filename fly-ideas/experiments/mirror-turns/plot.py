"""Plot actual FlyGym thorax paths and the two conditional nulls."""
import json
from pathlib import Path
import matplotlib.pyplot as plt
from matplotlib.ticker import MultipleLocator
from screen import tracks

trials,_ = tracks(Path('turns.csv'))
res = json.loads(Path('followup.json').read_text())
plt.rcParams.update({'text.color':'#193647','axes.labelcolor':'#193647',
                     'axes.spines.top':False, 'axes.spines.right':False,
                     'axes.edgecolor':'#b2bfc5', 'xtick.color':'#536c79',
                     'ytick.color':'#536c79','font.size':10})
fig, axes = plt.subplots(1,2,figsize=(11,4.4),width_ratios=[1,1.3])
fig.subplots_adjust(left=.085,right=.96,bottom=.2,top=.8,wspace=.31)
a,b=axes
a.set_title('36 траекторий FlyGym',loc='left',pad=25,fontweight='bold')
for i,col in enumerate(('#007868','#bf591b','#708599')):
    a.plot(trials[:,i,:,4].T, trials[:,i,:,5].T,color=col,alpha=.58,lw=1.25)
a.set_xlabel('Вперёд, мм')
a.set_ylabel('Поперечное смещение, мм')
a.set_aspect('equal',adjustable='box')
a.set_ylim(-2.7,2.7)
a.set_xlim(0,4.6)
a.xaxis.set_major_locator(MultipleLocator(1))
b.set_title('Совпадения из 42 клеток',loc='left',pad=25,fontweight='bold')
b.set(xlim=(0,42),ylim=(-.25,2.18),yticks=[],xlabel='Число совпадений направления')
b.spines['left'].set_visible(False)
for y,k,title in [(1.48,'overlap_no_side','Перестановки без учёта стороны мозга'),
                  (.42,'overlap_side','В пределах каждой стороны мозга')]:
    lo,hi=res[k]['central95']
    mean=res[k]['mean']
    b.plot([lo,hi],[y,y],color='#9ab4be',lw=7,solid_capstyle='butt')
    b.scatter(mean,y,color='#193647',s=30,zorder=4)
    b.text(0,y+.24,title)
    b.text(0,y-.06,f'{int(lo)}–{int(hi)}',va='center',color='#536c79')
    b.scatter(res['same'],y,color='#bf591b',marker='D',s=55,zorder=5)
b.set_xticks([0,10,20,30,36,42])
fig.text(.48,.04,'Полоса охватывает центральные 95% перестановок. Ромб = 36.',fontsize=9)
fig.savefig('turns.png',dpi=165)

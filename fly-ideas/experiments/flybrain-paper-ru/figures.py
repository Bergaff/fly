from pathlib import Path
import numpy as np,json,csv
from collections import Counter
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.ticker import FuncFormatter
E=Path(__file__).resolve().parent.parent
teal='#006c68';navy='#163553';red='#b44721';gray='#627484'
def load(s):return json.loads((E/s).read_text(encoding='utf-8'))
plt.rcParams.update({'font.family':'DejaVu Sans','font.size':10.2,'axes.spines.top':False,'axes.spines.left':False,'axes.spines.right':False,'axes.spines.bottom':False,'xtick.color':navy,'ytick.color':navy,'text.color':navy,'axes.labelcolor':navy,'axes.titlecolor':navy,'xtick.major.size':0,'ytick.major.size':0,'axes.axisbelow':True})
def save(id):
 plt.savefig(f'f{id}.png',dpi=280,facecolor='white');plt.close()
def grid(a,k='x'):a.grid(axis=k,color='#dce4e7',lw=.8)
def fmt(x):return ('%+.2f'%x).replace('.',',').replace('-','−')
fig,(a,b)=plt.subplots(1,2,figsize=(8,2.77),gridspec_kw={'width_ratios':[1.18,1]})
fig.subplots_adjust(left=.063,right=.981,top=.81,bottom=.22,wspace=.25)
d=Counter(len(r) for g in load('fly-memory/graph.json') for r in g['inputs'])
xx=list(sorted(d))
a.bar(range(len(d)),[d[x] for x in xx],color=[teal if 4<=v<=7 else '#839baa' for v in xx])
a.set_xticks(range(len(xx)),xx);a.set_yticks([0,250,500,750]);grid(a,'y')
a.set_xlabel('Число входов на клетку',labelpad=7);a.set_title('А   Клетки Кеньона',loc='left',size=11,weight='bold',pad=11)
rows=list(csv.DictReader(open(E/'flybrain-paper-ru/morphology.csv')))
v=np.array([int(t['cycles4']) for t in rows])/1000
b.hist(v[1:],bins=np.arange(296,318,2),color='#839baa',rwidth=.9);grid(b,'y')
b.axvline(v[0],color=red,lw=2)
b.set_xlim(295,317);b.set_xticks([296,302,308,314])
b.annotate('MaleCNS',xy=(v[0],b.get_ylim()[1]*.82),xytext=(v[0]-.7,b.get_ylim()[1]*.81),ha='right',color=red,size=9.3)
b.set_xlabel('Число четвёрок, тыс.',labelpad=7)
b.set_title('Б   Перемешанные графы',loc='left',size=11,weight='bold',pad=11)
save(1)
f,a=plt.subplots(figsize=(8,2.28));f.subplots_adjust(left=.085,right=.71,bottom=.26,top=.94)
r=load('fly-memory/language.json')['runs']
for k,name,c,ls,m in [('transformer','Transformer',gray,'-','^'),('shuffle','Перестановка',red,'--','s'),('fly','MaleCNS',teal,'-','o'),('gru','GRU',navy,':','D')]:
 v=np.mean([t['train_snapshot_bpc'] for t in r if t['kind']==k],0)
 a.plot(np.arange(64,385,64),v,label=name,color=c,lw=1.8,ls=ls,marker=m,ms=4.5,mfc='white' if k=='fly' else c)
a.legend(loc='center left',bbox_to_anchor=(1.03,.5),frameon=False);a.set_xticks(range(64,385,64));a.set_xlabel('Обновлений весов');a.set_ylabel('Бит на символ')
a.yaxis.set_major_formatter(FuncFormatter(lambda x,pos: str(x).replace('.',',')));grid(a,'y')
save(2)
fig,a=plt.subplots(figsize=(8,2.78));fig.subplots_adjust(left=.30,right=.85,bottom=.22,top=.96)
c=load('fly-brain-v40/analysis.json')['contrasts']
c=sorted(c,key=lambda x:(['pen','letter','har'].index(x['domain']),x['control']=='free'))
a.axvspan(-2,2,color='#eff6f5');a.axvline(0,color=gray,lw=.8);grid(a)
for j,t in enumerate(c):
 x=t['mean'];lo,hi=t['ci90']; col=teal if t['control']=='swap' else navy
 a.errorbar(x,5-j,xerr=[[x-lo],[hi-x]],fmt='o',ms=5,color=col,capsize=3,lw=1.7)
 a.text(2.24,5-j,fmt(x),va='center',color=col,weight='bold')
a.set_xlim(-2.2,2.2);a.set_ylim(-.5,5.55)
a.set_yticks(range(5,-1,-1),[k+'   '+l for k in ['PenDigits','Letter','HAR'] for l in ['перестановка','шесть входов']])
a.set_xticks(range(-2,3));a.set_xlabel('MaleCNS минус контроль, п. п.',labelpad=5)
save(3)
fig,a=plt.subplots(figsize=(8,2.55));fig.subplots_adjust(left=.218,right=.87,bottom=.225,top=.97)
v=load('fly-brain-v50/analysis.json')['balanced']['effects']['primary']['final']
a.axvline(0,color=navy,lw=1);grid(a)
for j,t in enumerate([*v['domains'].values(),v]):
 x=t['mean'];lo,hi=t['ci']; col=red if x<0 else teal if j<5 else navy
 a.barh(5-j,x,color=col,alpha=.27,height=.60)
 a.errorbar(x,5-j,xerr=[[x-lo],[hi-x]],fmt='o',ms=5,color=col,capsize=3,lw=1.6)
 a.text(6.6,5-j,fmt(x),va='center',color=col,weight='bold')
a.set_xlim(-6.3,6.3);a.set_ylim(-.6,5.6)
a.set_yticks(range(5,-1,-1),['PenDigits','Letter','HAR','Multiple Features','Segmentation','Среднее'])
a.set_xticks(range(-6,7,2));a.set_xlabel('Полная модель минус базовая, п. п.')
save(4)
fig,a=plt.subplots(figsize=(8,2.46));fig.subplots_adjust(left=.085,right=.925,bottom=.24,top=.94)
v=load('fly-brain-v60/analysis.json')['balanced']['tables']['overall']
grid(a,'y')
for k,c,lab in [('instant',gray,'Сразу'),('sleep',teal,'В паузе')]:
 y=[v[k][s] for s in ['prior','oldPre','oldHalf','oldPost']]
 a.plot(range(4),y,marker='o',ls='--' if k=='instant' else '-',color=c,lw=2,ms=5,label=lab)
 if k=='sleep':
  for j,value in enumerate(y):a.text(j,value+(2.2 if j!=1 else -4.7),('%.2f'%value).replace('.',',')+'%',ha='center',color=c,weight='bold',size=9.7)
a.set_ylim(59,97);a.set_yticks([60,70,80,90]);a.set_xticks(range(4),['Прошлый урок','До паузы','Середина','После паузы'])
a.set_ylabel('Точность, %');a.legend(ncol=2,loc='lower right',frameon=False)
save(5)

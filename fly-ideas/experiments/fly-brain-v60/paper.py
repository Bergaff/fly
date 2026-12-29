"""Rebuild the four-page English research note with ReportLab and DejaVu."""
import os
import json
from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import simpleSplit

os.environ['SOURCE_DATE_EPOCH']='1798574817'
fonts=Path(os.environ.get('FLY_FONTS','/usr/share/fonts/truetype/dejavu'))
for key,name in [('R','Sans'),('B','Sans-Bold'),('T','Serif')]:
    pdfmetrics.registerFont(TTFont(key,str(fonts/('DejaVu'+name+'.ttf'))))
read=lambda x:json.loads(Path(x+'.json').read_text())
study,ms=map(read,['analysis','medians'])
normal,skew=study['balanced'],study['skew']
base,nap=normal['tables']['overall']['instant'],normal['tables']['overall']['sleep']
main=normal['effects']['sleep-instant']
names=['PenDigits','Letter Recognition','Smartphone activity','Digit features','Image regions','Spoken letters']
W,H=A4
L,R=43,W-43
green,ink,muted,rust,light='#006554','#172e32','#4B6364','#A74620','#E6EEE7'
c=Canvas('paper.pdf',pagesize=A4,invariant=1)
c.setTitle('When to replay? Testing delayed rehearsal in a fly-inspired classifier')
c.setAuthor('FlyBrain 6.0 | Research note')


def text(x,y,s,size=10,font='R',col=ink,right=False):
    width=pdfmetrics.stringWidth(s,font,size)
    assert y<792 and (x<=R if right else x+width<R+1),(y,s)
    c.setFont(font,size)
    c.setFillColor(HexColor(col))
    (c.drawRightString if right else c.drawString)(x,H-y,s)


def line(x,y,end,yy,col=muted,size=.5):
    c.setLineWidth(size)
    c.setStrokeColor(HexColor(col))
    c.line(x,H-y,end,H-yy)


def rect(x,y,w,h,color=light):
    c.setFillColor(HexColor(color))
    c.rect(x,H-y-h,w,h,stroke=0,fill=1)


def page(n,topic):
    if n>1:
        c.showPage()
    text(L,36,'FLYBRAIN   /   6.0      +      RESEARCH NOTE',8,'B',green)
    text(R,36,topic.upper(),8,'B',green,True)
    line(L,49,R,49,green,1)
    line(L,801,R,801)
    c.setFont('R',8)
    c.setFillColor(HexColor(muted))
    c.drawString(L,24,'Supplement to FlyBrain 5.0    /    Computational experiment    /    Draft for review')
    c.drawRightString(R,24,f'{n}   /   4')


def para(y,s,size=10.4,font='T',lead=15,col=ink):
    for item in simpleSplit(s,font,size,R-L-1):
        text(L,y,item,size,font,col)
        y+=lead
    return y+9


def section(y,s):
    text(L,y+6,s,11.4,'B',green)
    return y+25


def table(y,heads,rows,points,step=22,size=9):
    for j,row in enumerate([heads]+rows):
        if j==0 or j%2==1:
            rect(L,y-step+6,R-L,step,green if j==0 else '#EDF3EE')
        for k,t in enumerate(row):
            text(points[k],y,str(t),size,'R' if j else 'B',ink if j else '#FFFFFF',k>0)
        y+=step
    return y+4


def ci(v):
    return ('[%+.3f, %+.3f]' if min(map(abs,v['ci']))<.005 else '[%+.2f, %+.2f]')%tuple(v['ci'])


def methods_page():
    page(2,'Protocol')
    text(L,86,'One memory budget, different schedules',18,'B')
    y=section(111,'Streams and held-out examples')
    y=para(y,'We used PenDigits, Letter Recognition, smartphone activity recognition, Multiple Features (pixel averages), Image Segmentation and ISOLET [1]. ISOLET introduced a new modality with separate speakers for training and testing. Duplicate feature vectors were removed, training first. We drew six or ten classes per stream. Five additional training samples per class set a calibration mean. This gives access to unlabelled features of future classes.')
    y=para(y,'Classes arrived in pairs. A lesson included 20 training samples per class in balanced streams or 24 and eight in the imbalance check. We randomly ordered samples within a lesson. At each boundary, we evaluated 32 held-out samples per seen class without a task identifier. Test labels never influenced the learner.')
    y=section(y,'Representation and memory')
    y=para(y,'We centred each input, mapped it to 274 channels using a common random sign matrix and normalised the vector. A fixed MaleCNS subgraph connected these channels to 3,715 Kenyon cells through 20,280 binary edges [2]. The 64 cells with the highest input sums divided by the square root of the receiving degree emitted 1/8, all others zero. A zero-initialised linear readout used W ← W + 0.5 (e[y] − Wx) xᵀ. A uniform reservoir held 32 labelled codes.')
    y=section(y,'What changes between schedules?')
    y=para(y,'The immediate learner followed each new example with one rehearsal before reservoir insertion. The first example was repeated once. The delayed learner stored new inputs during the lesson, then performed one rehearsal per input at the boundary, including the final boundary. Both policies selected the largest current squared error from up to eight sampled slots. Candidate counts were matched by rehearsal index. The reservoir evolved independently of the weights.')
    y=para(y,'These schedules also change which examples are available and which have high error. A diagnostic learner received exact copies of the immediate learner’s chosen records in the same order, replaying them after the lesson. This requires an external selection trace. It isolates the effect of reordering updates conditional on that trace.')
    y=section(y,'Paired inference')
    para(y,'For each dataset we ran 48 balanced and 24 imbalanced streams. We resampled paired differences within datasets 10,000 times and averaged datasets equally. Percentile intervals reflect Monte Carlo uncertainty conditional on six pools and one connectome. Streams reuse rows and subjects. Secondary comparisons have no multiplicity correction.')


def schedule_page():
    page(3,'Schedule comparisons')
    text(L,86,'Which updates helped?',20,'B')
    y=para(115,'Mean test accuracy (%) after all classes were presented. Old and new split the final test into previous classes and the last pair on balanced streams. Rare refers to the less frequent member of each pair in imbalanced streams. All conditions used two weight updates per training input.')
    rows=[]
    for m,label in [('instant','Immediate'),('sleep','After lesson'),('short','Every eight inputs'),('mixed','Half immediate'),('locked','Matched trace'),('twice','Current twice'),('instant_uniform','Immediate, uniform'),('sleep_uniform','After lesson, uniform'),('instant_rise','Immediate, drift'),('sleep_rise','After lesson, drift'),('swap_instant','Rewired, immediate'),('swap_sleep','Rewired, after lesson')]:
        v=normal['tables']['overall'][m]
        u=skew['tables']['overall'][m]
        rows.append([label,*['%.2f'%x for x in (v['final'],v['old'],v['latest'],u['final'],u['second'])]])
    y=table(y+9,['Schedule','Balanced','Old','New','Skewed','Rare'],rows,[49,277,339,400,480,545],19,8.7)
    y=section(y,'Mechanism checks')
    y=para(y,'The uniform control takes the first randomly sampled candidate. The drift rule prioritises the largest rise in squared error since that record was last updated. For a unit code and step size 0.5, the post-update squared error equals one quarter of its pre-update value. The rewired control exchanges edge endpoints within each hemisphere while preserving input and output degrees.')
    y=para(y,'Matched-trace delay minus immediate replay gave %+.2f pp %s. The difference between ordinary delayed and matched-trace replay was %+.2f pp %s. This second contrast combines availability and selection effects.'%(normal['effects']['locked-instant']['final']['mean'],ci(normal['effects']['locked-instant']['final']),normal['effects']['sleep-locked']['final']['mean'],ci(normal['effects']['sleep-locked']['final'])))
    y=section(y,'Sensitivity to exposure')
    r=skew['effects']['sleep-instant']
    para(y,'On imbalanced streams the overall difference was %+.2f pp %s, and the difference for rare classes was %+.2f pp %s. Between regimes the total number of inputs and class frequencies both change. The comparison within each regime keeps exposure matched.'%(r['final']['mean'],ci(r['final']),r['second']['mean'],ci(r['second'])))


def results_page():
    page(1,'Primary comparison')
    text(L,88,'When to replay?',26,'T')
    text(L,114,'Delayed rehearsal in a fly-inspired classifier',15,'B',green)
    y=para(147,'Can a small learner retain earlier classes by saving all rehearsal for pauses? We compared replay during learning with replay at the end of each lesson. We fixed the main comparison and the decision rule before scoring [7]. Both learners had the same storage allowance, number of weight updates and candidate count.')
    rect(L,y+1,R-L,75)
    for x,label,value in [(L+11,'IMMEDIATE',f"{base['final']:.2f}%"),(L+173,'AFTER LESSON',f"{nap['final']:.2f}%"),(L+337,'PAIRED DIFFERENCE',f"{main['final']['mean']:+.2f} pp")]:
        text(x,y+24,label,8.5,'B',green)
        text(x,y+56,value,19,'B')
    y=section(y+103,'Final accuracy difference in percentage points')
    text(L,y,'After lesson minus immediate replay   /   288 balanced streams   /   Paired 95% bootstrap intervals',9,'R',muted)
    r=main['final']
    data=[r['domains'][key] for key in ('pen','letter','har','mfeat','segment','isolet')]+[r]
    X=lambda v: 290+v*73
    start=y+33
    rect(L,start+6*29-16,R-L,27)
    for tick in (-1,0,1,2):
        x=X(tick)
        line(x,start-13,x,start+185,muted if tick==0 else '#cad7d2',.9 if tick==0 else .45)
        text(x-6,start+199,f'{tick:+d}' if tick else '0',8,'R',muted)
    for i,(name,record) in enumerate(zip(names+['Equal-weight mean'],data)):
        y=start+29*i
        color=green if record['mean']>0 else rust
        text(L+5,y+2,name,9,'B' if i==6 else 'R')
        lo,hi=record['ci']
        line(X(lo),y-1,X(hi),y-1,color,1.3)
        for end in (lo,hi):
            line(X(end),y-4,X(end),y+2,color,1)
        c.setFillColor(HexColor(color))
        c.circle(X(record['mean']),H-y+1,3.8,stroke=0,fill=1)
        text(R-5,y+2,f"{record['mean']:+.2f}  {ci(record)}",8.6,'B' if i==6 else 'R',ink,True)
    y=section(y+53,'Two of four decision criteria met')
    y=para(y,'The lower bound was positive, and the difference on the new speech dataset (ISOLET) was positive. The overall gain fell short of the required 2 pp. Accuracy on the last pair fell by %.2f pp, exceeding the allowed 1 pp loss. The predefined rule therefore gives no reason to switch to fully delayed replay.'%(-main['latest']['mean']))
    para(y,'Previous classes gained %+.2f pp %s and the latest pair changed by %+.2f pp %s. A small average gain conceals a trade-off between retaining earlier classes and learning the latest ones.'%(main['old']['mean'],ci(main['old']),main['latest']['mean'],ci(main['latest'])))


def discussion_page():
    page(4,'Interpretation and limits')
    text(L,86,'Recovery during a pause',20,'B')
    y=para(115,'We tracked the same previously seen classes across each transition. The next lesson added two alternatives to the classifier. Accuracy therefore reflects both competition from new classes and changes to existing weights. These transition averages differ from final test accuracy.')
    y=table(y+12,['Schedule','Prior end','Before pause','Midpoint','After pause'],
            [[label,*['%.2f%%'%v[k] for k in ('prior','oldPre','oldHalf','oldPost')]] for label,v in [('Delayed',nap),('Immediate',base)]],
            [49,235,353,444,545],20,8.9)
    y=para(y+9,'Inside the pause, accuracy recovered by %.2f pp %s. This comparison adds updates. Immediate replay had already spent them throughout the lesson, so the three snapshots for that schedule coincide. With both budgets spent, delayed replay still left earlier classes %.2f pp below their prior score.'%(nap['restored'],ci(normal['phases']['restored']),-nap['carry']))
    y=section(y,'Scope and replication')
    m=ms['balanced']['overall']
    y=para(y,'Two complete computations on one Linux CPU environment agreed on all 5,184 model records and the example traces. The maximum state budget used was 379,736 bytes, excluding working arrays, runtime and evaluation data. Median time per balanced stream including evaluation was %.1f ms for immediate and %.1f ms for delayed replay, excluding shared input encoding. Extra snapshots cost time.'%(m['instant'],m['sleep']))
    y=para(y,'Earlier work studied sleep and replay in neural models [3–6]. Our “sleep” is supervised rehearsal of stored codes and target labels. The encoder uses a subgraph of one fly. The inputs, plasticity and timing are artificial. The delayed learner differed from its degree-preserving rewired control by %+.2f pp %s. These results establish no special benefit of native wiring, biological mechanism or language-model capability.'%(normal['effects']['sleep-swap_sleep']['final']['mean'],ci(normal['effects']['sleep-swap_sleep']['final'])))
    w=read('wiring')['balanced']
    y=para(y,'In a post hoc comparison, the gain from delay on the native graph minus that on the rewired graph was %+.2f pp %s. This paired interval includes zero.'%(w['mean'],ci(w)))
    y=para(y,'A half-immediate schedule ranked first on balanced streams, but its advantage narrowed under imbalance. A fresh test should fix this policy in advance and include a new dataset with unseen subjects. The current runs share a machine and dataset pools. Independent replication remains open.')
    y=section(y,'Sources and materials')
    repo='https://github.com/Bergaff/fly/blob/'
    path='/fly-ideas/experiments/fly-brain-v60/'
    for j,(label,url) in enumerate([
        ('UCI datasets, preprocessing, citations and licences',repo+'arena/01a0b34a-fly'+path+'SOURCES.md'),
        ('Janelia Research Campus. MaleCNS download and release information.','https://male-cns.janelia.org/download/'),
        ('González et al. (2020). eLife. doi.org/10.7554/eLife.51005','https://doi.org/10.7554/eLife.51005'),
        ('Hayes et al. (2021). Neural Computation. doi.org/10.1162/neco_a_01433','https://doi.org/10.1162/neco_a_01433'),
        ('Golden et al. (2022). PLOS Comput Biol. doi.org/10.1371/journal.pcbi.1010628','https://doi.org/10.1371/journal.pcbi.1010628'),
        ('Tadros et al. (2022). Nat Commun. doi.org/10.1038/s41467-022-34938-7','https://doi.org/10.1038/s41467-022-34938-7'),
        ('FlyBrain 6.0 protocol, commit 9c856a1. Decision criteria and stream seeds.',repo+'9c856a1bc0a76b466daffc3cb664f9e3a37d90f7'+path+'PLAN.md')
    ],1):
        text(L,y,f'[{j}]',8.4,'B',green)
        text(L+22,y,label,8.5)
        c.linkURL(url,(L,H-y-3,R,H-y+10),relative=0)
        y+=15
    text(L,y+7,'AI-assisted code, analysis and writing. This technical note has not been peer reviewed.',8.6,'B',muted)


results_page()
methods_page()
schedule_page()
discussion_page()
c.save()

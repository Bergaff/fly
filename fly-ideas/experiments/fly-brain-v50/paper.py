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

os.environ['SOURCE_DATE_EPOCH']='1798461076'
fonts=Path(os.environ.get('FLY_FONTS','/usr/share/fonts/truetype/dejavu'))
for key,name in [('R','Sans'),('B','Sans-Bold'),('T','Serif')]:
    pdfmetrics.registerFont(TTFont(key,str(fonts/('DejaVu'+name+'.ttf'))))
read=lambda x:json.loads(Path(x+'.json').read_text())
study,follow,ms=map(read,['analysis','followup-analysis','medians'])
normal,skew=study['balanced'],study['skew']
base,all_on=normal['tables']['overall']['000'],normal['tables']['overall']['111']
main=normal['effects']['primary']
names=['PenDigits','Letter Recognition','Smartphone activity','Map digits','Image regions']
W,H=A4
L,R=43,W-43
green,ink,muted,rust,light='#006554','#172e32','#4B6364','#A74620','#E6EEE7'
c=Canvas('paper.pdf',pagesize=A4,invariant=1)
c.setTitle('Adaptive sparsity and selective replay in a fly-inspired classifier')
c.setAuthor('FlyBrain 5.0 | Research note')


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
    text(L,36,'FLYBRAIN   /   5.0      +      RESEARCH NOTE',8,'B',green)
    text(R,36,topic.upper(),8,'B',green,True)
    line(L,49,R,49,green,1)
    line(L,801,R,801)
    c.setFont('R',8)
    c.setFillColor(HexColor(muted))
    c.drawString(L,24,'Supplement to FlyBrain 4.0    /    Computational experiment    /    Draft for review')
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
    return '[%+.2f, %+.2f]'%tuple(v['ci'])


page(1,'Main result')
text(L,93,'Adaptive sparsity and selective replay',23,'T')
text(L,124,'in a fly-inspired classifier',23,'T')
text(L,152,'Does a controller improve retention under a fixed update budget?',11,'B',green)
y=section(181,'Abstract')
y=para(y,'A fly-inspired classifier can vary its number of active cells, prioritise difficult examples for replay, and evict redundant examples. We crossed the three policies in five class-incremental tasks. Each learner made two weight updates per training example, with 32 replay slots and a common limit of 512 KiB of numerical state.')
y=para(y,'In 240 balanced streams, enabling all three policies improved final accuracy by %.2f percentage points (pp), paired 95%% bootstrap interval %s. However, the system lost %.2f pp more on earlier classes and regressed on image regions. It missed our prespecified success criterion. Prioritising difficult examples was the most consistent contributor. A follow-up on new streams favoured 64 fixed winners over the adaptive controller.'%(main['final']['mean'],ci(main['final']),main['loss']['mean']))
y=section(y,'Figure 1   /   Final accuracy difference by dataset')
cx,scale=345,26
for x in (-6,-4,-2,0,2,4,6):
    line(cx+scale*x,y,cx+scale*x,y+167,green if x==0 else '#C2D3C9',1 if x==0 else .5)
    text(cx+scale*x+4,y+183,str(x),8,'R',muted,True)
for j,(name,r) in enumerate(zip(names+['Equal-weight mean'],[*main['final']['domains'].values(),main['final']])):
    mid=y+15+j*27
    text(L,mid+3,name,9,'B' if j==5 else 'R')
    col=green if r['mean']>0 else rust
    line(cx+scale*r['ci'][0],mid,cx+scale*r['ci'][1],mid,col,2)
    c.setFillColor(HexColor(col))
    c.circle(cx+scale*r['mean'],H-mid,3.8,stroke=0,fill=1)
    text(R,mid+3,'%+.2f'%r['mean'],9,'B',col,True)
y=para(y+207,'All three policies minus 16 winners with uniform reservoir replay. Horizontal intervals are paired bootstrap estimates in pp. Map digits and image regions were new to this series.',9,'R',13,muted)
y=section(y,'Decision rule')
para(y,'The plan required a gain of at least two points, a positive lower bound, a gain on both new datasets and at most one point of additional loss on previous classes. Two of five conditions held. The standard concerns a deployment choice under these tasks, not statistical significance alone.')


page(2,'Protocol')
text(L,86,'An online controller with three decisions',18,'B')
y=section(111,'Streams and representation')
y=para(y,'The original three pools were PenDigits, Letter Recognition and smartphone activity recognition. We added Multiple Features (240 pixel averages, first 150 rows per class for training) and Image Segmentation (official partition, six of seven classes per run). Duplicate vectors were removed, training first. There were 48 balanced and 24 imbalanced streams per dataset. All settings were fixed before scoring [1].')
y=para(y,'We sampled six or ten classes, presented them in pairs, shuffled within each pair and tested all seen classes at each boundary on 32 held-out rows per class. Five other training rows per class set a common mean, so future classes contributed unlabelled calibration data. A random sign matrix mapped centred vectors to 274 normalised inputs. We used one binary MaleCNS projection onto 3,715 Kenyon cells with 20,280 edges [2]. Each input sum was divided by the square root of the receiving cell’s degree.')
y=section(y,'1    How many cells should be active?')
y=para(y,'Each code retains the k highest responses, setting each to 1/√k. A single linear readout predicts the class. The controller starts with 16 and selects among 8, 16, 32 and 64 winners. Before each training update it scores all four nested codes against the newly supplied one-hot target. Exponentially weighted squared losses, with weight 0.05 on the latest sample, select k for the next input. Test labels never affect this decision.')
y=section(y,'2    Which example should be replayed?')
y=para(y,'The delta rule first corrects the prediction on the new example with step size 0.5. Then a second correction uses one old example, or the current one on the first step. Priority selects the largest current squared error among up to eight uniformly sampled distinct slots. The control uses the first sampled slot. A replayed code retains its original width. This is a simple loss-based policy related to [3–5].')
y=section(y,'3    Which example should leave the buffer?')
y=para(y,'The baseline maintains a uniform reservoir. When full, the adaptive alternative adds the incoming candidate temporarily, selects a most frequent class, and removes one end of the most similar pair in that class by binary cosine. Ties and the endpoint are random. The incoming candidate can be rejected. Eviction removes access for future replay, without reversing earlier weight changes.')
y=section(y,'What was measured?')
para(y,'Final accuracy weights all classes equally. Old-class loss averages the accuracy drop from first evaluation to final evaluation across earlier pairs. A positive drop can reflect competition from new classes. The 95% intervals resample paired streams 10,000 times within each fixed dataset, averaging datasets equally.')


page(3,'Results')
text(L,86,'The contribution of each policy',19,'B')
y=para(115,'The factorial panel contains every combination of three switches. All use the same observed projection. Accuracy and loss are percentages and percentage points, respectively. Timing is median milliseconds per balanced stream for learning and evaluation, excluding shared feature preparation.')
rows=[]
for k,title in zip(['000','001','010','011','100','101','110','111'],
                    ['Reference','Eviction','Priority','Priority + eviction','Width','Width + eviction','Width + priority','All three']):
    b=normal['tables']['overall'][k]
    v=skew['tables']['overall'][k]
    rows.append([title,*['%.2f'%n for n in (b['final'],b['loss'],v['final'],v['second'],ms['balanced']['overall'][k])]])
y=table(y+9,['Active policies','Balanced','Loss','Skewed','Rare','ms'],rows,[49,249,312,380,462,545],20,8.6)
y=section(y,'Marginal effects in balanced streams')
rows=[]
for key,title in [('width','Adaptive width'),('hard','Priority replay'),('balance','Balanced eviction')]:
    effect=normal['effects'][key]
    rows.append([title,'%+.2f'%effect['final']['mean'],ci(effect['final']),'%+.2f'%effect['loss']['mean']])
y=table(y+6,['Policy','Accuracy Δ','95% interval','Old-class loss Δ'],rows,[49,272,406,545],21)
y=para(y,'Each marginal difference averages four matched contrasts. Priority raised final accuracy and reduced old-class loss. Replacing uniform sampling with balanced eviction had the opposite effect. Under equal numbers of updates, ordinary replay beat showing the current example twice by %.2f pp. The control isolates access to older examples, but extra scoring still takes time.'%normal['effects']['replay']['final']['mean'])
y=section(y,'When one class occurs three times as often')
y=para(y,'In each imbalanced pair, 24 examples belonged to the first class and eight to the second, compared with 20 and 20 in balanced streams. All policies within a stream had equal update counts. Between regimes, both total exposure and relative frequency changed. The full model improved rare-class accuracy by %.2f pp %s but lowered common-class accuracy by %.2f pp. These are secondary analyses.'%(skew['effects']['primary']['second']['mean'],ci(skew['effects']['primary']['second']),skew['tables']['overall']['000']['first']-skew['tables']['overall']['111']['first']))
y=section(y,'Anatomical specificity')
para(y,'With all three switches enabled, the original wiring differed from degree-preserving rewiring by %+.2f pp %s in balanced streams. This comparison alone establishes neither anatomical superiority nor biological equivalence.'%(normal['effects']['wiring']['final']['mean'],ci(normal['effects']['wiring']['final'])))


page(4,'Follow-up and sources')
text(L,86,'A stronger fixed-width control',19,'B')
y=para(114,'After examining the primary results, we specified a separate follow-up [6]. The best observed combination used adaptive width and priority replay with a uniform reservoir. We compared it with fixed widths on 160 additional balanced streams, 32 per dataset. These draws reused the same data pools.')
rows=[]
for k,label in [('000','Uniform, 16'),('k64','Uniform, 64'),('h8','Priority, 8'),('010','Priority, 16'),('h32','Priority, 32'),('h64','Priority, 64'),('110','Priority, adaptive')]:
    rows.append([label,'%.2f'%follow['final']['means'][k],'%.2f'%follow['loss']['means'][k]])
y=table(y+9,['Replay and winner count','Final accuracy (%)','Old-class loss (pp)'],rows,[49,382,545],19)
r=follow['final']['110-h64']
z=follow['final']['h64-k64']
y=para(y,'With priority replay, adaptive width scored %+.2f pp relative to 64 fixed winners %s. At 64 winners, priority improved on uniform replay by %+.2f pp %s. This analysis was motivated by the primary outcomes. The original decision stands.'%(r['mean'],ci(r),z['mean'],ci(z)))
y=section(y,'Limitations and reproducibility')
y=para(y,'The 520 streams yielded 6,520 model evaluations. Two executions agreed on all recorded results except time. The maximum numerical state was 314,260 bytes including the graph and fixed-capacity arrays. Runtime overhead, temporary tensors and test fixtures were outside that accounting. Equal update counts do not guarantee equal arithmetic cost. The single graph, arbitrary input map, reused images and unadjusted secondary contrasts limit generalisation. There is no comparison to a language model or live animal.')
y=section(y,'Sources and implementation   /   Click a reference')
root='https://github.com/Bergaff/fly/'
refs=[
('FlyBrain 5.0. Original protocol, Git commit 6babb27.',root+'blob/6babb274f19a177233afb522f40c99458a51f46e/fly-ideas/experiments/fly-brain-v50/PLAN.md'),
('Janelia Research Campus. MaleCNS v1.0, binary projection subset.','https://male-cns.janelia.org/download/'),
('Schaul et al. Prioritized Experience Replay.','https://arxiv.org/abs/1511.05952'),
('Aljundi et al. Online Continual Learning with Maximally Interfered Retrieval.','https://arxiv.org/abs/1908.04742'),
('Chaudhry et al. On Tiny Episodic Memories in Continual Learning.','https://arxiv.org/abs/1902.10486'),
('FlyBrain 5.0. Follow-up protocol, Git commit 1f8a660.',root+'blob/1f8a660025db3432c25492414c1a73acb36828fd/fly-ideas/experiments/fly-brain-v50/FOLLOWUP.md'),
('UCI datasets, input checksums, splits, model code and analysis.',root+'tree/arena/01a0b34a-fly/fly-ideas/experiments/fly-brain-v50')]
for i,(label,url) in enumerate(refs,1):
    text(L,y,f'[{i}]',8.4,'B',green)
    text(L+25,y,label,8.6)
    c.linkURL(url,(L,H-y-3,R,H-y+10),relative=0)
    y+=18
para(y+6,'AI-assisted computational study and manuscript draft. Author verification, independent replication and review of related work are outstanding.',9.2,'R',13,muted)
c.save()

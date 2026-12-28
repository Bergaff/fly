"""Generate the English working paper with tables and vector figures from raw summaries."""
from pathlib import Path
import json
import statistics
import os
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import simpleSplit
from reportlab.lib.pagesizes import A4

fonts = Path(os.environ.get('FLY_FONTS','/usr/share/fonts/truetype/dejavu'))
for key,name in [('R','Sans'),('B','Sans-Bold'),('T','Serif')]:
    pdfmetrics.registerFont(TTFont(key,str(fonts/('DejaVu'+name+'.ttf'))))
read = lambda f:json.loads(Path(f+'.json').read_text())
main,extra,ret,times = map(read,('analysis','extra-analysis','retrieval','times'))
d = main['domains']
ds = list(d)
names = ['PenDigits','Letters','Activity']
labels = ['MaleCNS','Rewired','Six inputs','16 winners','256 winners','1,024 cells','2,048 cells','No degree scaling','Winner amplitudes','Dense amplitudes','Hebbian sum','MaleCNS + replay','Direct delta','Direct + replay','Nearest centroid','Streaming LDA','Softmax archive']
ink,green,dim,light,red = '#182F34','#006554','#496162','#E6F1EA','#A04528'
os.environ['SOURCE_DATE_EPOCH']='1798447816'
W,H = A4
c = Canvas('paper.pdf',pagesize=A4,invariant=1)
c.setTitle('Does projection wiring matter for one-pass class-incremental learning?')
c.setAuthor('FlyBrain 4.0 | Working paper')
L,R = 43,W-43


def txt(x,y,text,size=10,font='R',col=ink,right=False):
    c.setFillColor(HexColor(col))
    c.setFont(font,size)
    assert y<799 and (right or x+pdfmetrics.stringWidth(text,font,size)<W-31), (y,text)
    (c.drawRightString if right else c.drawString)(x,H-y,text)


def line(x,y,x2,y2,col=dim,width=.5):
    c.setLineWidth(width)
    c.setStrokeColor(HexColor(col))
    c.line(x,H-y,x2,H-y2)


def rect(x,y,w,h,col=light):
    c.setFillColor(HexColor(col))
    c.rect(x,H-y-h,w,h,stroke=0,fill=1)


def page(i,topic):
    if i>1:
        c.showPage()
    txt(L,37,'FLYBRAIN    /    4.0     +     WORKING PAPER',8,'B',green)
    txt(R,37,topic.upper(),8,'B',green,True)
    line(L,49,R,49,green,1)
    line(L,801,R,801)
    c.setFont('R',8)
    c.setFillColor(HexColor(dim))
    c.drawString(L,24,'Computational study    /    Draft for author review    /    No peer review')
    c.drawRightString(R,24,f'{i}    /    6')


def para(y,text,size=10.4,font='T',lead=15,col=ink):
    for s in simpleSplit(text,font,size,R-L-1):
        txt(L,y,s,size,font,col)
        y += lead
    return y+9


def title(y,s):
    txt(L,y,s,19,'B')
    return y+29


def section(y,s):
    txt(L,y+6,s,11.3,'B',green)
    return y+24


def table(y,heads,rows,points,step=22,size=9):
    for j,row in enumerate([heads]+rows):
        if j==0 or j%2==1:
            rect(L,y-step+6,R-L,step,green if j==0 else '#EFF4F0')
        for k,t in enumerate(row):
            txt(points[k],y,str(t),size,'R' if j else 'B',ink if j else '#FFFFFF',k>0)
        y += step
    return y+5


page(1,'Abstract and main result')
txt(L,93,'Does projection wiring matter for',24,'T')
txt(L,125,'one-pass class-incremental learning?',24,'T')
txt(L,154,'A paired equivalence study of one Drosophila mushroom-body graph',11,'B',green)
y = section(185,'Abstract')
y = para(y,'We asked whether replacing observed projection-neuron inputs to Kenyon cells affects final classification accuracy under an artificial input mapping. We paired one binary MaleCNS graph with a degree-preserving rewiring and an independent six-input control. We used 48 random streams on each of three UCI datasets, with a fixed 64-winner code and delta-rule readout. The practical margin was two percentage points (pp).')
y = para(y,'In the primary series all six paired 90% confidence intervals lay within the specified margin. The tightest comparison was PenDigits against independent inputs (−1.24 pp, 90% CI −1.97 to −0.50). The joint test failed at a one-point margin. Even at two points, the original rule missed joint equivalence on 144 additional streams. All degree-preserving contrasts passed in both series. The largest observed advantage of the anatomical graph was 0.62 pp. In descriptive analyses, replay and winner count changed accuracy more than substituting the wiring. The inference concerns random streams on fixed data under a fixed rule. It does not establish biological interchangeability.')
y = section(y+4,'Figure 1   /   Anatomical minus control accuracy')
y += 8
cx,scale = 361,53
rect(cx-2*scale,y,4*scale,146)
for k in [-2,-1,0,1,2]:
    x = cx+scale*k
    line(x,y,x,y+146,green if k==0 else '#AEC6BA',1 if k==0 else .5)
    txt(x+4,y+161,str(k),8,'R',dim,True)
for i,r in enumerate(main['contrasts']):
    yy = y+14+23.5*i
    txt(L,yy+3,names[i//2]+'   /   '+('rewired' if i%2==0 else 'six inputs'),9)
    lo,hi = r['ci90']
    line(cx+lo*scale,yy,cx+hi*scale,yy,green,2)
    c.setFillColor(HexColor(ink))
    c.circle(cx+r['mean']*scale,H-yy,3.8,stroke=0,fill=1)
    txt(R,yy+3,f"{r['mean']:+.2f}",9,'B',ink,True)
y = para(y+185,'Points are mean differences in pp. Lines show paired 90% t intervals. The shaded region is the prespecified equivalence band. A negative value favours the control.',9.1,'R',13,dim)
y = section(y,'Scope')
para(y,'We compare storage-limited classifiers and separately probe Russian paraphrase retrieval. All observations are computational. We make no claim about neural activity in a living animal or superiority to generative language models.')


page(2,'Protocol')
y = title(86,'Design and estimand')
y = section(y,'Motivation')
y = para(y,'Expansion and sparse selection have been used for similarity search [1] and fly-inspired associative learning [2]. Structured convergence can affect odour discrimination in an input-dependent manner [3,4]. Our question is narrower. If arbitrary numeric features enter through a fixed random map, how much does exact wiring contribute relative to two specified alternatives? A negative result under this map cannot dismiss sensory specialisation.')
y = section(y,'Paired streams')
y = para(y,'We used PenDigits, Letter Recognition and smartphone activity recognition (HAR) [5–7]. We kept official writer or subject splits for PenDigits and HAR. Letters used the first 16,000 rows for training. We removed duplicate vectors in order, training first. Available train/test counts were 7,494/3,498, 15,071/3,597 and 7,352/2,947. No test item supplied a training update.')
y = para(y,'For each stream we permuted labels and used ten classes (six in HAR). Each class contributed five separate calibration items, 20 training items and 32 test items. Label-stratified sampling let the calibration mean include future classes. Only the mean entered the model. We subtracted it, applied a shared random ±1 matrix to 274 channels and normalised each vector to unit length. We shuffled examples within successive two-class blocks. At each boundary, prediction covered all classes seen so far without a task identifier.')
y = section(y,'Circuit and readout')
y = para(y,'The fixed MaleCNS v1.0 subset [8] contains 20,280 binary edges from 274 cholinergic antennal-lobe projection neurons to 3,715 Kenyon cells. The source pipeline retained edges of weight at least three and cells with at least two inputs. Rewiring attempted 20 edge exchanges per edge within each side while preserving both degree sequences, excluding duplicate links. Mean retained edge overlap was %.2f%%. The other control sampled six distinct inputs per cell across both sides (22,290 edges). It changes additional structure.'%(100*main['overlap']))
y = para(y,'For each cell we divided the sum of input values by the square root of its degree. The 64 largest outputs received value 1/8, all others zero. Row order broke ties. A zero-initialised linear readout used W ← W + 0.5 (e[y] − Wx) xᵀ with a one-hot target. Prediction used the largest score among seen classes.')
y = section(y,'Endpoints')
para(y,'Primary accuracy is the proportion correct after the last block. Stage average weights boundaries equally. Loss is the mean change in pp from each earlier block’s initial accuracy to its final accuracy, positive for deterioration. This measure also reflects competition from new classes.')


page(3,'Inference')
y = title(86,'Equivalence under a fixed learning rule')
y = para(y,'We fixed the margin and decision rule in Git commit fb4b13f before scoring. For each dataset and control, the paired differences across 48 streams were tested against −2 and +2 pp by two one-sided t tests (TOST, α = .05) [9]. The two-point tolerance is an engineering choice. Joint equivalence requires all six tests to pass, an intersection–union decision. The table gives the larger one-sided p value. Individual contrasts are descriptive.')
rows = []
for i,r in enumerate(main['contrasts']):
    interval = lambda k:'[%+.2f, %+.2f]'%tuple(r[k])
    rows.append([names[i//2],('Rewired','Six inputs')[i%2],f"{r['mean']:+.2f}",interval('ci90'),interval('ci95'),'<.001' if r['p']<.001 else f"{r['p']:.4f}"])
y = table(y+14,['Dataset','Control','Δ pp','90% CI','95% CI','TOST p'],rows,[49,210,270,375,479,545],23,8.7)
y = section(y,'How close was the decision?')
y = para(y,'All six 90% intervals fit inside ±2 pp and ±3 pp, but the joint criterion failed at ±1 pp. In PenDigits against independent inputs, the lower 90% endpoint was −1.972 pp, only 0.028 pp from the boundary. Its 95% interval excluded zero. A measurable control advantage can therefore coexist with practical equivalence under the chosen tolerance.')
y = para(y,'A paired percentile bootstrap with 10,000 resamples per contrast also placed all six 90% intervals inside ±2 pp. For PenDigits against independent inputs the bootstrap interval was [−1.96, −0.54]. The standard deviations of individual paired differences ranged from 2.11 to 4.06 pp. A mean within tolerance does not ensure the same for an arbitrary stream.')
y = section(y,'Unit of inference')
y = para(y,'Each seed varied the selected examples, class order, random input map and random controls together. We condition on the data pools and one connectome. Streams reuse rows, subjects and writers. The intervals estimate Monte Carlo variation in the conditional experiment. They do not measure uncertainty across new datasets, animals or users. We did not pool individual queries as independent replicates.')
y = section(y,'Replication')
para(y,'Two executions regenerated all 144 stream descriptions and per-block hit counts identically. The second execution used the same software and machine. Timing measurements were excluded from equality checks. Independent laboratory replication remains open.')

page(4,'Model comparisons')
y = title(86,'Learning rules and representation')
y = para(y,'Mean final accuracy (%) and mean loss on old blocks (pp). Smaller loss is better. Columns P, L and H denote PenDigits, Letters and HAR. Size is the largest packed state over all streams, in KiB. Comparisons beyond the six primary tests are descriptive.')
rows = []
for m,label in zip(d['pen'],labels):
    rows.append([label]+[f"{d[k][v][field]:.2f}" for field in ('final','loss') for k,v in zip(ds,[m]*3)]+[f"{max(d[k][m]['maxBytes'] for k in ds)/1024:.1f}"])
y = table(y+10,['Method','P %','L %','H %','P loss','L loss','H loss','KiB'],rows,[49,233,281,330,388,441,495,546],18,8.5)
y = section(y,'Controls')
y = para(y,'Ablations changed one setting from the reference except where logically linked. Smaller layers used random subsets and kept 64 winners, changing sparsity. Amplitude and dense variants used L2-normalised values. Hebbian learning summed features by class. Replay added one prior reservoir sample per update after the first (capacity 32) [10]. Its gain includes extra updates.')
y = para(y,'The last five rows bypass the graph. The streaming LDA variant [11] uses a pooled within-class covariance plus a diagonal ridge of 0.1 times its mean diagonal. The archive stores every training projection and sums exp(12 × cosine) per class [12]. It led on digits. LDA led on letters and activity. The highest-scoring method depends on the task.')
y = section(y,'Resource accounting')
para(y,'The 512 KiB ceiling covers an Int8 input matrix, calibration mean, packed graph, Float32 parameters, buffers and a 1 KiB allowance for counters and configuration. Temporary batches and runtime memory are excluded. Dense matrix updates still process inactive coordinates. The original graph requires 20,280 edge contributions per input.')


page(5,'Sensitivity and retrieval')
y = title(86,'Where the conclusion changes')
y = para(y,'After inspecting primary scores, we fixed an exploratory extension (bd17c5e) using 48 new seeds per dataset and the same pools. Each stream crossed all three wirings with four learning configurations. None of the four configurations passed the six-way equivalence rule in this extension. All twelve degree-preserving contrasts passed individually. Six independent-input contrasts failed. Failure leaves equivalence unresolved.')
y = para(y,'Even at 64 winners with the original delta rule, the HAR comparison against six independent inputs yielded −0.95 pp [−2.04, +0.13] at 90%. The joint conclusion is sensitive to streams. The primary result therefore provides limited evidence for a general tolerance claim.')
y = section(y,'Table   /   Change from the reference on additional streams')
rows = []
for r in extra['changes']:
    rows.append([names[ds.index(r['domain'])],dict(k16='16 winners',hebb='Hebbian sum',fly_replay='Replay')[r['rule']],f"{r['mean']:+.2f}",'[%+.2f, %+.2f]'%tuple(r['ci95'])])
y = table(y+8,['Dataset','Change on MaleCNS','Δ pp','Paired 95% CI'],rows,[49,300,399,545],17,8.6)
y = para(y,'Fewer winners and replay increased the mean on all three tasks. These post hoc contrasts share data and have no multiplicity correction. A new task family is needed for confirmation.',9.2,'R',13,dim)
y = section(y,'Separate probe   /   Russian paraphrase retrieval')
y = para(y,'We excluded normalised strings seen in FlyBrain 3.0. In each of two disjoint ParaPhraser partitions [13], 128 keys were queried by 64 positive and 64 negative paired headlines. We maximised correct accepts on training pairs at ≤5% false accepts. Test counts follow. The final two rows use a single random projection of frozen multilingual MiniLM features [14].')
rows = [[name,r['top'],r['correct'],r['false'],f"{r['bytes']/1048576:.3f}"] for name,r in zip(['Word + fragment Dice','MiniLM','50/50 score mixture','MiniLM + MaleCNS','MiniLM + rewiring'],ret['test']['methods'].values())]
y = table(y+7,['Method','Top 1 / 64','Correct / 64','False / 64','MiB'],rows,[49,300,396,483,545],16,8.4)
para(y,'Only MiniLM alone stayed within the empirical test limit. Six false accepts prevent interpreting 45 correct accepts as a clear improvement. Label coverage and potential pretraining overlap limit inference.',9.1,'R',13,dim)


page(6,'Reproducibility and references')
y = title(86,'Scope, implementation and sources')
y = para(y,'These experiments test artificial projections into a single binary subgraph. We omit synaptic weights, cell subtype-specific dynamics and natural odour alignment. No learning rule was tuned on the test streams. Alternative hyperparameters, broader tasks and stronger baselines could change the ordering. The English draft requires author, provenance and literature review before submission.')
y = section(y,'Reproduction')
y = para(y,'Python 3.12.14, NumPy 2.3.5, SciPy 1.17.0, single-thread numerical kernels on a shared Linux CPU. Median measured encoding, fitting and reading for the reference on digits took 47.7 ms per stream, excluding graph setup and sampling. Features were computed in batches and reused for repeated test reads. A separate three-stream process peaked at 367.7 MiB RSS, including Python, data preparation and scratch space. ONNX Runtime 1.23.2 ran the retrieval probe separately.')
y = para(y,'The retrieval budget of 160 MiB includes model and tokenizer files, original keys and stored features. The Int8 encoder used 384 pooled coordinates with unit norm, at most 128 tokens per text. Thresholds covered 0 to 1 in steps of .01, plus abstain-all, with margins of 0, .02, .05 or .10. Equal scores abstained. The exact matched key determined success.')
y = section(y,'References and data   /   Select a line to open its source')
refs = [
('Dasgupta, Stevens & Navlakha (2017). A neural algorithm for a fundamental computing problem.','10.1126/science.aam9868'),
('Shen, Dasgupta & Navlakha (2023). Reducing catastrophic forgetting with associative learning.','10.1162/neco_a_01615'),
('Zheng et al. (2022). Structured sampling of olfactory input by the fly mushroom body.','10.1016/j.cub.2022.06.031'),
('Cheng et al. (2025). Hybrid neural networks in the mushroom body drive olfactory preference.','10.1126/sciadv.adq9893'),
('Alpaydin & Alimoglu. UCI Pen-Based Recognition of Handwritten Digits.','10.24432/C5MG6K'),
('Slate. UCI Letter Recognition.','10.24432/C5ZP40'),
('Reyes-Ortiz et al. UCI Human Activity Recognition Using Smartphones.','10.24432/C54S4K'),
('Janelia Research Campus. MaleCNS v1.0, ALPN to KC subgraph.','https://male-cns.janelia.org/download/'),
('Lakens (2017). Equivalence tests. Social Psychological and Personality Science.','10.1177/1948550617697177'),
('Chaudhry et al. On tiny episodic memories in continual learning.','https://arxiv.org/abs/1902.10486'),
('Hayes & Kanan (2020). Lifelong machine learning with deep streaming LDA.','10.1109/CVPRW50498.2020.00118'),
('Ramsauer et al. Hopfield networks is all you need.','https://arxiv.org/abs/2008.02217'),
('Pivovarova et al. (2017). ParaPhraser. Russian paraphrase corpus and shared task.','https://huggingface.co/datasets/merionum/ru_paraphraser'),
('Xenova. ONNX export of paraphrase-multilingual-MiniLM-L12-v2.','https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2')]
for i,(ref,url) in enumerate(refs,1):
    txt(L,y,f'[{i}]',8.4,'B',green)
    txt(L+29,y,ref,8.4,'R')
    c.linkURL(url if url.startswith('https') else 'https://doi.org/'+url,(L,H-y-3,R,H-y+10),relative=0)
    y += 18
y = section(y+2,'Code and disclosures')
para(y,'FlyBrain 4.0, Bergaff/fly, branch arena/01a0b34a-fly. The repository provides source links, checksums, stream indices, raw hits, test scores and build scripts. Calculations and manuscript preparation used AI-assisted code generation. No human or animal experiments were conducted.',9.4,'R',13)
c.save()

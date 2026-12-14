"""Render the observed-service run from wall_study.py."""
import json
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D

with open('wall-results.json') as f:
    data=json.load(f)['shared']
job=data['job']
route=data['results']['shared']['dry above']
m=route['metrics']
runs={n:p for n,_,p in route['runs']}
ink,sub,grey='#172f43','#486174','#eae7df'
drain,vent,main,alert='#0f638e','#008279','#263c56','#b34221'
fig=plt.figure(figsize=(15,9),facecolor='white')
def label(x,y,t,sz=11,c=ink,weight='normal'):
    fig.text(x,y,t,fontsize=sz,color=c,weight=weight,va='top')

label(.038,.956,'The shared drop and the crossover',24,ink,'bold')
label(.039,.897,'Tight wall   /   Study 01     •     16″ studs and joists on center     •     Inches from the model origin     •     Diagnostic only',12,sub)
fig.add_artist(Line2D([.04,.96],[.85,.85],color=grey))
wall=fig.add_axes([.047,.132,.345,.62])
plan=fig.add_axes([.423,.132,.222,.62])
wall.set(xlim=(10,80),ylim=(-6,100),xlabel='X  ·  Along wall',ylabel='Z  ·  Height above joists')
plan.set(xlim=(38,64),ylim=(39,-4),xlabel='X  ·  Along wall',ylabel='Y  ·  Distance from wall')
for ax in (wall,plan):
    ax.set_aspect('equal')
    ax.set_facecolor('#fafafa')
    ax.tick_params(length=0,labelsize=9,colors=sub,pad=5)
    ax.spines[:].set_visible(False)
    ax.xaxis.label.set_color(sub)
    ax.yaxis.label.set_color(sub)
    ax.grid(axis='y',color='#e8edef',lw=.6,zorder=0)
for x in range(16,81,16):
    wall.axvspan(x-.75,x+.75,color=grey)
for x in job['bay']:
    plan.axvspan(x-.75,x+.75,color=grey)
wall.axhline(0,color='#a0998a',lw=1.2)
plan.axhline(0,color='#a0998a',lw=1.2)
label(.067,.805,'01    Wall elevation',15,ink,'bold')
label(.423,.805,'02    Floor plan',15,ink,'bold')
label(.686,.805,'03    Rule check',15,ink,'bold')

def pipe(ax,ps,k,color,width):
    xs=[p[0] for p in ps]
    ys=[p[k] for p in ps]
    ax.plot(xs,ys,color='white',lw=width+3,solid_capstyle='round')
    ax.plot(xs,ys,color=color,lw=width,solid_capstyle='round')
    ax.scatter(xs,ys,s=width*6,c=color,edgecolors='white',lw=.8,zorder=4)

for n,ps in runs.items():
    if n in ('main','wc','dry','feed0'):
        continue
    waste=n.startswith(('arm','drop'))
    pipe(wall,ps,2,drain if waste else vent,4 if waste else 3)
for b in m['bores']:
    if b['excess']>0:
        wall.scatter(b['x'],b['z'],s=70,facecolors='none',edgecolors=alert,lw=1.6,zorder=6)
for n,c,width in [('main',main,8),('feed0',drain,5),('dry',vent,4)]:
    pipe(plan,runs[n],1,c,width)
def note(ax,x,y,t,c=ink,ha='left'):
    ax.text(x,y,t,fontsize=9.5,color=c,ha=ha,va='center',weight='bold',zorder=7,
            bbox=dict(facecolor='#fafafa',edgecolor='none',pad=1))
note(wall,50,92,'Stack',vent,'right')
note(wall,68,45,'Shower\nvent',vent,'right')
note(wall,32,40,'Washer\nvent',vent)
note(wall,48,17,'2″ drop',drain,'right')
note(wall,65,27,'Lavatory',drain,'right')
note(wall,28,14,'Washer',drain,'right')
note(wall,23,-2.4,'Low offset',vent)
note(plan,46,-1.8,'Dry',vent,'right')
note(plan,51,-1.8,'Drain',drain)
note(plan,55.5,16,'WC',main)
note(plan,55.5,26,'26″',vent)
note(plan,55.5,32,'32″',drain)
note(plan,55.5,37,'3″ main',main)
hx,hy,z1,z2=route['crossing']
plan.annotate('Vent\nabove',xy=(hx,hy),xytext=(39,11),fontsize=10,color=vent,weight='bold',
              arrowprops=dict(arrowstyle='->',color=vent,shrinkB=5),zorder=8)
x=.686
label(x,.745,'CONNECTED   /   STRICT CHECK FAILED',12,alert,'bold')
label(x,.69,'Wye                 Axial roll       Entry        Test',11,sub,'bold')
for i,(n,title,limit) in enumerate([('feed0','Drain',22.5),('dry','Dry vent',45)]):
    a=m['entries'][n]
    for dx,t in [(0,title),(.091,f"{a['roll']:.1f}°"),(.16,f"{a['entry']:.2f}°"),(.22,f'≥ {limit:g}°')]:
        label(x+dx,.648-i*.039,t,11,ink)
label(x,.55,'Other conflicts',12,alert,'bold')
label(x,.508,'The return turns below the washer arm.\nRings mark oversized stud bores in the\nassumed 2×4 wall.',11,ink)
label(x,.398,'Remaining space',12,ink,'bold')
for i,(key,name) in enumerate([('gap','Between padded pipes'),('top','Below floor'),('board','Above fixed 2×4 at 8 ft')]):
    label(x,.353-i*.038,name,11,sub)
    label(x+.206,.353-i*.038,f'{m[key]:.3f}″',11,ink,'bold')
label(x,.203,'The model adds 0.156″ to each pipe\nradius. At 0.250″, the crossing needs\nat least 0.138″ more space.',10.5,sub)
label(.04,.041,'Floor plan cropped at 39″. Pipe widths are illustrative. The model assumes washer and lavatory heights of 10″ and 24″ and a lavatory 2″ off center.',10,sub)
fig.savefig('whole-wall.png',dpi=175)

"""Compare two floor plans and the complete stress matrix."""
import csv
import json
from matplotlib import pyplot as plt
from matplotlib.patches import Circle,Rectangle

with open('variants.json') as f:
    rows=json.load(f)
with open('variants.csv','w',newline='') as f:
    writer=csv.writer(f)
    writer.writerow(['case','test','joist centers','stud shift','washer x','lav x','wc x','wc y',
                     'stack x','shower vent x','fixed header','selectable header','wc elbow (deg)',
                     'wet roll','washer roll','drop x','stack pickup x'])
    for row in rows:
        j=row['job']
        p=row.get('plan',{})
        runs=p.get('runs',[])
        writer.writerow([row['name'],row['group'],j['bay'],j['stud_origin'],
                         *(a[0] for a in j['wall']),*j['floor'][:2],j['stack'],j['external'],
                         row['initial_status'],row['status'],row.get('turn'),p.get('wet'),p.get('other'),
                         [round(ps[0][0],3) for k,d,ps in runs if k=='drop'],
                         next((round(ps[0][0],3) for k,d,ps in runs if k=='stack'),None)])

ink='#132f49'
navy='#2c4976'
green='#007b70'
orange='#bd591c'
fig=plt.figure(figsize=(13,8),facecolor='#fafaf6')
fig.text(.045,.923,'What changes when the joists move one inch?',fontsize=22,color=ink,weight='bold')
fig.text(.045,.875,'Tight wall   /   16″ studs   /   Main fixed at X = 54″   /   Wet branch first   /   22.5° minimum effective entry',color=ink,fontsize=12)
for i,(title,caption) in enumerate([('Original bay','Both drops on the left'),('Joists +1″','Drops on opposite sides')]):
    loc=.04+.205*i
    ax=fig.add_axes([loc,.19,.19,.55])
    ax.axis('off')
    row=rows[4+i]
    ax.set(xlim=(38,65),ylim=(53,-4),aspect='equal')
    for x in row['job']['bay']:
        ax.axvspan(x-.75,x+.75,color='#ded7ca')
    runs=row['plan']['runs']
    pipes=[ps for name,d,ps in runs if name in ('collector','branch')]
    for ps,col,width in zip(pipes,[navy,orange,green],[3.5,2.375,2.375]):
        ax.plot(*list(zip(*ps))[:2],color=col,lw=width*5.15,solid_capstyle='round')
        ax.plot(*list(zip(*ps))[:2],color='white',lw=.8,ls='--')
    ax.add_patch(Circle((54,16),1.75,fc='white',ec=navy,lw=2))
    ax.text(54,16,'T',ha='center',va='center',color=navy,weight='bold')
    ax.set_title(title,color=ink,fontsize=15,weight='bold',pad=15)
    fig.text(loc+.095,.15,caption,ha='center',fontsize=11,color=ink)
for i,(name,c) in enumerate([('Washer',orange),('Lavatory',green),('Toilet / main',navy)]):
    fig.text(.05+i*.126,.09,name,color=c,weight='bold',fontsize=12)
ax=fig.add_axes([.49,.19,.48,.61])
ax.axis('off')
ax.set(xlim=(0,12),ylim=(10,-.8))
ax.text(0,-.4,'Fixture or framing change',weight='bold',color=ink,fontsize=13)
ax.text(11.85,-.4,'Fits',ha='right',weight='bold',color=ink,fontsize=13)
groups=[('joist','16″ joists'),('joist','19.2″ joists'),('stud','Stud shift'),('washer','Washer'),('lav','Lavatory'),('wc_y','Toilet depth'),('wc_x','Toilet sideways'),('stack','Vent stack'),('shower','Shower vent'),('crossing','Adjacent bay')]
for y,(group,title) in enumerate(groups):
    data=[r for r in rows if r['group']==group]
    if group=='joist':
        data=data[9*y:9*y+9]
    ax.text(0,y+.5,title,va='center',color=ink,fontsize=11)
    for k,row in enumerate(data):
        ok=row['status']=='fit'
        color=('#136597' if row['initial_status']!='fit' else green) if ok else '#e6dcd0'
        x=3.45+.815*k
        ax.add_patch(Rectangle((x,y+.14),.76,.72,fc=color))
        delta=row['name'].split()[-1].replace('+0','0')
        ax.text(x+.38,y+.5,delta,fontsize=9,ha='center',va='center',color='white' if ok else '#713017')
    ax.text(11.85,y+.5,f"{sum(r['status']=='fit' for r in data)}/{len(data)}",ha='right',va='center',weight='bold',color=ink)
fig.text(.49,.165,'Offsets in inches     •     Blue cells needed a different vent connection.',color=ink,fontsize=10)
fig.text(.49,.12,'Green = fit     /     Tan = no fit found     /     Toilet +2″ uses a 22.5° elbow.',color=ink,fontsize=10)
fig.text(.49,.075,'Two combined cases omitted from matrix. Rough geometry only.',color=ink,fontsize=10)
fig.savefig('variants.png',dpi=160)

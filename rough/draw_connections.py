"""Draw the actual selected pipes from the paired benchmark."""
import json
from matplotlib import pyplot as plt
from matplotlib.patches import Circle,Rectangle

with open('connections.json') as f:
    cases={r['name']:r for r in json.load(f)}
ink='#18324b'
colors=['#2f4e85','#b45419','#007969']
fig=plt.figure(figsize=(12,8.5),facecolor='#fbfaf6')
fig.text(.045,.937,'Two ways to make room in a tight joist bay',weight='bold',fontsize=22,color=ink)
fig.text(.045,.893,'16″ framing    /    3″ main fixed at X = 54″    /    Same toilet, washer and lavatory ports in all three plans',color=ink,fontsize=12)
for i,(name,title,desc) in enumerate([
    ('16 / +0','Original wall','Both drops left of the main'),
    ('Studs -1','Studs moved 1″ left','Washer offsets twice'),
    ('shower -16','Shower vent one bay left','Vent fits between the drops')]):
    r=cases[name]
    job=r['job']
    runs=r['plan']['runs']
    center=.18+i*.32
    fig.text(center,.819,title,weight='bold',ha='center',fontsize=15,color=ink)
    fig.text(center,.783,desc,ha='center',fontsize=11,color=ink)
    ax=fig.add_axes([center-.15,.19,.30,.56])
    ax.axis('off')
    ax.set(xlim=(35,67),ylim=(52,-7),aspect='equal')
    for x in job['bay']:
        ax.add_patch(Rectangle((x-.75,1.75),1.5,52,fc='#e7ddcf'))
    ax.add_patch(Rectangle((35,-1.75),32,3.5,fc='#ebece7'))
    for x in [48,64]:
        ax.add_patch(Rectangle((x+job['stud_origin']-.75,-1.75),1.5,3.5,fc='#948374'))
    paths=[p for n,d,p in runs if n in ('collector','branch')]
    for ps,col,diam in zip(paths,colors,[3.5,2.375,2.375]):
        xs,ys,zs=zip(*ps)
        ax.plot(xs,ys,color=col,lw=diam*5.78,solid_capstyle='round')
        ax.plot(xs,ys,color='white',lw=.8,ls='--')
        ax.add_patch(Circle(ps[0][:2],diam/2,fc='white',ec=col,lw=1.8,zorder=4))
    for k,tag in enumerate(['T','W','L']):
        x,y,_=paths[k][0]
        ax.text(x,y,tag,ha='center',va='center',color=colors[k],weight='bold',fontsize=8,zorder=5)
    if i==2:
        x=job['external']
        ax.add_patch(Circle((x,0),.95,fc='#7746ad',zorder=5))
        ax.text(x,-3,'Vent',ha='center',va='bottom',color='#7746ad',weight='bold')
    else:
        x=48+job['stud_origin']
        ax.text(x,-3,'Stud',ha='center',va='bottom',color='#756459',weight='bold')
    ax.text(57,26,'26″',va='center',color=ink)
    ax.text(57,46,'46″',va='center',color=ink)
    xs=[ps[0][0] for ps in paths[1:]]
    fig.text(center,.154,f'Drop centers   {xs[0]:.2f}″  /  {xs[1]:.2f}″',ha='center',color=ink,fontsize=11)
for col,txt,x in zip(colors,['T   Toilet and main','W   Washer','L   Lavatory wet path'],[.11,.42,.66]):
    fig.text(x,.088,txt,weight='bold',color=col,fontsize=12)
fig.text(.5,.036,'Plan view • Tie distances measured from wall • Hubs omitted • Schematic geometry, vent eligibility and construction tolerances unverified',ha='center',color=ink,fontsize=9)
fig.savefig('connections.png',dpi=170)

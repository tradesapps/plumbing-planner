import json
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D

rows=json.load(open('results.json'))
fig,axes=plt.subplots(1,3,figsize=(12,6))
for ax,i,key,title in zip(axes,[0,2,0],['separate/dry/straight','separate/wet/straight','separate/dry/straight'],
    ['A    Separate drops','B    Lavatory wet path','C    Wall elevation • A']):
    row=rows[i]
    plan=row['best'][key]
    wall=ax==axes[-1]
    ax.set_title(title+'\n16″ joists   /   '+str(row['offset'])+'″ offset',loc='left',pad=14)
    if wall:
        for j in range(16,81,16): ax.axvspan(j-.75,j+.75,color='#ede7dc')
        ax.set(xlim=(12,84),ylim=(-10,102),ylabel='Height above joists (in)')
    else:
        for j in (48,64):
            x=j+row['offset']
            ax.axvspan(x-.75,x+.75,color='#ede7dc')
        ax.set(xlim=(37,72),ylim=(75,-5),ylabel='Distance from wall (in)')
    ax.set_aspect('equal')
    ax.set_xlabel('Along wall (in)')
    for name,d,ps in plan['runs']:
        if wall and name in ('floor','collector','branch','return vent'): continue
        if not wall and name in ('arm','riser','header','stack','drop'): continue
        color='#087f82' if 'vent' in name or name in ('riser','header','stack') else '#31467a'
        ax.plot([p[0] for p in ps],[p[2 if wall else 1] for p in ps],lw=d*3.1,color=color,solid_capstyle='round')
    ax.spines[['top','right']].set_visible(False)
    ax.tick_params(labelsize=8)
fig.legend([Line2D([],[],lw=5,color=c) for c in ['#31467a','#087f82','#ede7dc']],
           ['Drain (right branch carries air in B)','Vent','Framing'],loc='lower center',ncol=3,frameon=False)
fig.suptitle('Bathroom rough study    /    Underfloor plans and wall elevation',fontsize=16)
fig.tight_layout(rect=(0,.07,1,.96))
fig.savefig('plans.png',dpi=150)

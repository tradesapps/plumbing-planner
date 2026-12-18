"""Render the selected candidate. Requires matplotlib."""
import json
from math import atan2, degrees
import matplotlib.pyplot as plt
from matplotlib.patches import Circle, Rectangle, Arc

with open('roll-results.json') as f:
    study=json.load(f)
r=study['results']['street']
best=r['best']
m=best['metrics']
runs=best['runs']
branch=[p for n,d,p in runs if n=='branch']
wet=branch[1]
navy,green,orange,wood,ink='#233d69','#007869','#b85a1f','#e6ddd1','#132e42'
plt.rcParams.update({'text.color':ink,'font.size':11})
fig=plt.figure(figsize=(13,8),facecolor='#fafaf7')
fig.text(.05,.935,'Can a rolled wye fit this joist bay?',fontsize=23,weight='bold')
fig.text(.05,.889,'Rough geometry    /    16″ framing    /    −5″ joist offset    /    ¼″ per foot fall    /    8 ft to assumed blocking',fontsize=12)
fig.text(.05,.812,'01    Under the floor',weight='bold',fontsize=14)
fig.text(.35,.812,'02    Wet branch viewed along the main axis',weight='bold',fontsize=14)
ax=fig.add_axes([.052,.14,.25,.61])
ax.axis('off')
ax.set(xlim=(36,67),ylim=(55,-4),aspect='equal')
for x in [43,59]:
    ax.axvspan(x-.75,x+.75,color=wood)
for points,d,col in [(runs[1][2],3.5,navy),(branch[0],2.375,orange),(wet,2.375,green)]:
    ax.plot(*list(zip(*points))[:2],color=col,lw=d*5.8,solid_capstyle='round')
    ax.plot(*list(zip(*points))[:2],color='white',lw=.75,ls='--')
for i,(label,c) in enumerate([('Washer',orange),('Lav.',green)]):
    x=branch[i][0][0]
    ax.text(x+(-.6 if not i else .6),-2,label,ha='right' if not i else 'left',color=c,weight='bold')
ax.add_patch(Circle((54,16),1.75,fc='white',ec=navy,lw=2))
ax.text(57,16,'Toilet',va='center',weight='bold')
for y,word in zip(best['stations'],['Wet tie','Washer tie']):
    ax.text(57,y,word+'\n'+str(y)+'″',va='center',fontsize=10)
ax.annotate('Offset',xy=(48,31.6),xytext=(36,36),arrowprops=dict(arrowstyle='->',color=ink))
ax.text(54,54,'To blocking ↓',ha='center',color='white',bbox=dict(fc=navy,ec='none',pad=4))
ax=fig.add_axes([.345,.48,.603,.29])
ax.axis('off')
ax.set(xlim=(42,60),ylim=(-7,.5),aspect='equal')
for x in (43,59):
    ax.axvspan(x-.75,x+.75,color=wood)
ax.axhline(0,color=ink,lw=1)
a=wet[-2]
b=wet[-1]
x,z=b[0],b[2]
h=(a[2]-z-(b[1]-a[1])/48)/(1+1/48**2)**.5
ax.plot([x,a[0]],[z,z+h],lw=12,color=green)
ax.add_patch(Circle((x,z),1.75,fc=navy))
ax.add_patch(Circle((a[0],z+h),1.1875,fc=green))
ax.plot([45,x],[z,z],color='#81929b',ls='--')
ax.plot([a[0],x],[z+h,z],color='white',ls='--')
ax.add_patch(Arc((x,z),13,13,theta1=180-best['wet'],theta2=180,color=ink))
ax.text(46.6,z+1.2,f"{best['wet']}°",ha='right',weight='bold')
ax.text(x,z-.65,'3″',color='white',ha='center',weight='bold')
ax.text(a[0],z+h+.26,'2″',color='white',ha='center',weight='bold')
ax.text(44,-6.55,f"Branch elevation above horizontal   {m['entry'][1]:.2f}°",fontsize=11)
fig.text(.35,.417,'03    Main centerline depth at 8 ft',weight='bold',fontsize=14)
low,high=m['depth_band']
ax=fig.add_axes([.35,.235,.59,.14])
ax.axis('off')
ax.set(xlim=(5.6,5.78),ylim=(-1,1))
ax.axhspan(-.14,.14,color=wood)
ax.fill_between([low,high],-.14,.14,color=green)
for d,label in [(low,'Too high for branches'),(high,'Too low for blocking buffer')]:
    ax.plot([d,d],[-.24,.24],color=ink)
    ax.text(d,-.52,f'{d:.3f}″',ha='center',weight='bold')
    ax.text(d+(-.005 if d==low else .005),.5,label,ha='right' if d==low else 'left',fontsize=10)
ax.plot([5.7],[0],marker='o',mec='white',mfc=navy,ms=10)
ax.text(5.7,.5,'5.700″',ha='center',weight='bold')
fig.text(.35,.187,f'Only {high-low:.3f}″ between the two limits for this layout.',fontsize=13,weight='bold',color=green)
fig.text(.35,.139,'Depth measured down from joist tops. The ¼″ blocking buffer is assumed.',fontsize=10)
fig.text(.05,.051,'Schematic projections • Pipe barrels shown without hubs • Idealized wall turns • Wet-vent eligibility and code compliance unverified',fontsize=10)
fig.savefig('roll.png',dpi=180)

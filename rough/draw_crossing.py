"""Draw the turned-sweep trial from the emitted centerlines."""
import json
from math import degrees, atan2, dist
from pathlib import Path
import matplotlib.pyplot as plt
from matplotlib.patches import Ellipse
from offsets import OD

ink, muted, paper = '#142e42', '#466277', '#f6f6f1'
orange, teal = '#bd4c18', '#00796e'
row = next(r for r in json.loads(Path('crossing.json').read_text())['trials']
           if r['label'] == 'Turned sweeps + 45')
fit, job = row['best'], row['job']
vent, drain = fit['upper'], fit['lower']
x, y, zd, zv = fit['crossing']
pad = row['radial_allowance']
plt.rcParams.update({'font.family':'DejaVu Sans', 'text.color':ink, 'font.size':11})
fig = plt.figure(figsize=(13, 10), facecolor=paper)


def label(x, y, s, sz=11, c=ink, bold=False, **kw):
    fig.text(x, y, s, fontsize=sz, color=c, weight='bold' if bold else 'normal', **kw)


label(.06,.946,'ROUGH NETWORK     /     04     +     TIGHT WALL',10,teal,True)
label(.06,.892,'One bay, two pipes trading places',25,ink,True)
label(.06,.853,'The 1½″ dry vent passes over the 2″ drain. Wall penetrations and wye locations are modeled estimates.',12,muted)
label(.06,.794,'01    PLAN   /   Viewed from above',12,ink,True)
label(.94,.794,'Inches from wall    →',11,muted,ha='right')
ax = fig.add_axes([.061,.46,.88,.315])
ax.set_xlim(-2,52)
ax.set_ylim(60.2,41.8)
ax.set_aspect('equal')
ax.set_facecolor('white')
ax.spines[:].set_visible(False)
ax.set_xticks(range(0,51,5))
ax.tick_params(colors=muted, length=0, pad=6, labelsize=10)
ax.set_yticks([])
for a in range(0,51,5):
    ax.axvline(a,color='#e5eced',lw=.8)
for a in job['bay']:
    ax.axhspan(a-.75,a+.75,color='#dfd4bd')
    ax.text(51,a,'JOIST',ha='right',va='center',size=8,color='#716047',weight='bold')

def trace(ps, color, width):
    u, v = zip(*[(p[1],p[0]) for p in ps])
    for w, c in [(width+4,'white'), (width,color)]:
        ax.plot(u,v,color=c,lw=w,solid_capstyle='round',solid_joinstyle='round')
    ax.plot(u[:-1],v[:-1],'o',ms=4,color='white')

ax.axvline(0,color='#86959b',lw=1.3)
trace([job['floor'],job['outlet']],ink,16)
trace(drain['path'],orange,10)
trace(vent['path'],teal,8)
ax.text(14,47.9,'2″ drain   •   lower',ha='center',color=orange,weight='bold')
ax.text(13.5,51.95,'1½″ dry vent   •   upper',ha='center',color=teal,weight='bold')
ax.text(34,55.9,'3″ main   →   fixed blocking at 96″',color=ink,ha='center',size=10)
ax.text(16,55.9,'WC',weight='bold',ha='center',size=10)
for branch in (vent,drain):
    end = branch['path'][-1][1]
    ax.text(end,57.3,f'{end:g}″ tie',weight='bold',ha='center',size=10)
    ax.plot(end,54,'o',ms=4,color='white')
ax.axvline(y,ls=(0,(4,4)),lw=1.2,color=muted)
ax.text(y,57.5,'A',ha='center',va='center',bbox=dict(boxstyle='circle',fc=ink,ec='none'),color='white',weight='bold')
ax.text(y+1,57.5,f'{y:.2f}″',va='center',color=muted,size=10)
label(.06,.407,'02    SECTION A   /   Across the bay',12,ink,True)
ax = fig.add_axes([.06,.135,.435,.24])
ax.set_xlim(42,60)
ax.set_ylim(-6,.75)
ax.set_aspect('equal')
ax.set_facecolor('white')
ax.spines[:].set_visible(False)
ax.set_xticks([])
ax.set_yticks([0,-2,-4,-6],['0','2','4','6″'])
ax.tick_params(colors=muted,length=0,pad=4,labelsize=9)
for a in job['bay']:
    ax.axvspan(a-.75,a+.75,color='#dfd4bd')
for depth in (-2,-4,-6):
    ax.axhline(depth,color='#e5eced',zorder=0)
ax.axhspan(0,.75,color='#d4dde0')
ax.text(51,.36,'UNDERSIDE OF FLOOR',ha='center',va='center',size=8,weight='bold',color=muted)
# Constant-Y cut of a circular cylinder with unit direction u.
# Its long axis lies along the XZ projection and has scale 1/abs(u_y).
for branch,z,c,name in [(vent,zv,teal,'Dry vent'),(drain,zd,orange,'Drain')]:
    a,b = branch['path'][:2]
    fact = dist(a,b)/abs(b[1]-a[1])
    rot = degrees(atan2(b[2]-a[2],b[0]-a[0]))
    d = OD[branch['size']]
    for diameter,fc,ec in [(d+2*pad,'white',c),(d,c,c)]:
        ax.add_patch(Ellipse((x,z),diameter*fact,diameter,angle=rot,fc=fc,ec=ec,lw=1))
    ax.plot(x,z,'+',color='white',ms=7)
    ax.text(52.4,z,name+'\n'+f'{-z:.2f}″ deep',color=c,va='center',weight='bold',size=10,linespacing=1.35)
ax.text(44.2,-5.55,'Depth to centerline',color=muted,size=9)
label(.53,.407,'03    CLEARANCE   /   Conditional fit',12,ink,True)
for yi,(name,num) in zip([.353,.310,.267],[
    ('Closest gap between the two lines',fit['pipe_gap']),
    ('Top of vent to floor at wall',fit['top_gap']),
    ('Main over fixed 2×4',row['board'])]):
    label(.53,yi,name,11,muted)
    label(.94,yi,f'{num:.3f}″',13,ink,True,ha='right')
label(.53,.21,f"Wye roll     {drain['roll']}° drain   /   {vent['roll']}° vent",12,orange,True)
label(.53,.166,'The drain meets the slope test only. The earlier\nentry-angle assumption would reject this route.',10.8,muted,linespacing=1.4)
label(.06,.088,'Plan lines are schematic. The section shows pipe outside diameters with a 0.156″ radial allowance in outline.',10,muted)
label(.06,.059,'Geometry study only. Fitting bodies, floor openings, vent rules and above-floor connections still need verification.',10,ink,True)
fig.savefig('crossover.png',dpi=170)

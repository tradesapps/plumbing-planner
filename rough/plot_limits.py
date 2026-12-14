"""Render the two active limits at the wet drop for the fixed washer case."""
import json
import matplotlib.pyplot as plt

with open('wet-sweep.json') as f:
    rows = json.load(f)[220:351]
x = [r['roll'] for r in rows]
stud = [r['wet_x']-48-.75-2.875/2 for r in rows]
top = [r['wet_top_gap'] for r in rows]
passes = [r['roll'] for r in rows if r['status']=='pass']
fig,ax = plt.subplots(figsize=(10,5.1))
ink='#16304c'
fig.subplots_adjust(left=.10,right=.96,bottom=.22,top=.77)
fig.text(.06,.89,'Where the wet branch fits',weight='bold',fontsize=19,color=ink)
fig.text(.06,.82,'Washer route fixed  •  Main depth 5.70″ at 8 ft  •  2.875″ branch envelope',color=ink,fontsize=11)
ax.axvspan(min(passes),max(passes),color='#e2f3ec')
ax.axhline(0,color=ink,lw=1)
ax.plot(x,stud,color='#aa5317',lw=2.6)
ax.plot(x,top,color='#00776f',lw=2.6)
ax.axvline(30,ls=':',color=ink)
ax.text(29.8,.57,'30°',ha='right',weight='bold',color=ink)
ax.text(22.15,.46,'Clearance below floor',color='#00776f',weight='bold')
ax.text(34.94,.42,'Clearance to stud',color='#aa5317',weight='bold',ha='right')
ax.text(28.7,-.12,'24.8° to 32.6°   •   rough fit',color=ink,weight='bold',ha='center')
ax.set(xlim=(22,35),ylim=(-.18,.71),xlabel='Axial roll (degrees)',ylabel='Gap (inches)')
ax.spines[['right','top']].set_visible(False)
fig.text(.06,.038,'Negative gap means overlap. Sampled every 0.1°. The 22.5° entry test is off for this branch. The wye opening is unmodeled.',fontsize=9,color=ink)
fig.savefig('roll-window.png',dpi=180)

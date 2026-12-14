import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle

fig, ax=plt.subplots(figsize=(10,4.2))
ax.set_aspect('equal')
ax.set_xlim(68,102)
ax.set_ylim(-10.5,1)
ax.axhline(0,color='#415165')
ax.axhline(-9.25,color='#415165')
ax.add_patch(Rectangle((94.25,-9.25),3.5,1.5,color='#d5ae72'))
ax.fill_between([68,102],[-7.5+28/48,-7.5-6/48],[-4+28/48,-4-6/48],color='#c6e7e5')
ax.plot([68,102],[-5.75+28/48,-5.75-6/48],color='#046f74')
for x,z in [(72,-5.25),(96,-5.75)]:
    ax.scatter(x,z,color='#043c46')
    ax.text(x,z+.5,f'{x/12:g} ft   /   {z:g}″',ha='center')
ax.annotate('0.213″ gap at far edge',xy=(97.75,-7.64),xytext=(78,-8.7),arrowprops=dict(arrowstyle='->'))
ax.text(96,-8.7,'2×4',ha='center')
ax.text(69,-1.2,'Same pipe at ¼″ per foot   •   3½″ outside diameter')
ax.set_xlabel('Distance from wall (inches)')
ax.set_ylabel('Elevation from joist top (inches)')
ax.set_title('Side view  /  Assumed flat blocking centered at eight feet',loc='left')
ax.spines[['top','right']].set_visible(False)
fig.tight_layout()
fig.savefig('profile.png',dpi=160)

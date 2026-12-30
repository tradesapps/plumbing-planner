"""Frozen controls for #233. Construct by laying out real cuts, not by solving.
Only the 'job' object crosses the discovery boundary. Dimensions in inches.
"""
from math import sin, cos, radians, hypot
import json
from pathlib import Path

def plant(spans, grade=.375, diameter=2.625):
    # Each span contains signed elbow angles and exposed pipe lengths from face to face.
    # Axes of outlets updated by rotating in an inclined work plane.
    x = z = 0.
    holes = []
    witness = {"turns": [], "cuts": []}
    for j, (turns, gaps) in enumerate(spans):
        assert len(turns) + 1 == len(gaps) and sum(turns) == 0
        u, v = 1., 0.
        for i, gap in enumerate(gaps):
            ends = [abs(a) for a in turns[max(0,i-1):i+1]]
            length = gap + sum({45:2.25,22.5:1.25}[a] for a in ends)
            x += u * length / hypot(1,grade/12)
            z += v * length
            cut = gap + .75*len(ends)
            if j and not i:
                witness["cuts"][-1] += cut
            else:
                witness["cuts"].append(cut)
            if i < len(turns):
                a = radians(turns[i])
                u, v = u*cos(a)-v*sin(a), v*cos(a)+u*sin(a)
                witness["turns"].append(turns[i])
        holes.append(dict(x=x,z=z,diameter=diameter))
    end = holes.pop()
    del end["diameter"]
    return dict(job=dict(grade=grade,holes=holes,end=end), witness=witness)

p = ([45,-45],[3.375,2.875,3.0625])
m = ([-45,45],[3.0625,2.875,3.375])
q = ([22.5,-22.5],[3,5.0625,4.125])
r = ([-22.5,22.5],[3,4.5,4])
cases = dict(
    return45=plant([p,m]),
    mixed=plant([q,m,q]),
    small=plant([q,r],.3125),
    single=plant([([22.5,22.5,-45],[2.375,.3125,1.75,3.0])]),
    offset=plant([p,([], [16]),m]),
    tight=plant([p,m],diameter=2.5),
    conflict=plant([p,m],diameter=2.375),
    straight=plant([([], [16]),([],[16])]),
)
Path('tests/bay/planted.json').write_text(json.dumps(cases, indent=2)+'\n')

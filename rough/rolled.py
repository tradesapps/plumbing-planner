"""One-bay experiment. Distances in inches, angles in degrees. No production router."""
from collections import Counter
from itertools import product
from math import sin, cos, radians, hypot, sqrt, asin, degrees, ceil, floor
import json
from search import BATH

JOB = dict(BATH, outlet=(54,96,-5.70), wet_index=1, bay=(43,59))
G = 1/48
N = hypot(1,G)
# ABS 3x2 wye 601 and return 321 or street 323. Socket inferred from 100.
LENGTH = {'hub':4.65625+1.5, 'street':4.65625+2.125-(1.8125-.125)/2}

def main(job,y):
    x,end,z = job['outlet']
    return (x,y,z+(end-y)*G)

def lead(job,y,side,angle,length):
    """Upstream unit axis (0,-1,G)/N, normal up (0,G,1)/N.
    Rotate the lateral unit vector into normal up, then bisect with upstream.
    A parallel approach gives an exact 45 degree bend at the other end.
    """
    x,_,z = main(job,y)
    t = radians(angle)
    scale = length/sqrt(2)
    return (x+side*scale*cos(t), y+scale*(-1+G*sin(t))/N,
            z+scale*(G+sin(t))/N)

def branch(job,y,side,angle,length,shift,turn):
    ex,ey,ez = lead(job,y,side,angle,length)
    points = [(ex,ey,ez),main(job,y)]
    # A pair of opposed 45s can shift one lane after a neighboring line ends.
    if shift:
        # The diagonal must fall by its full plan length, not just its Y projection.
        # Rotate the offset plane up until the 45 diagonal also has grade G.
        tilt = G*(sqrt(2)-1)
        span = abs(shift)/sqrt(1-tilt**2)
        dy = span*(1-G*tilt)/N
        dz = span*(G+tilt)/N
        points[:0] = [(ex+shift,turn-dy,ez+G*(ey-turn)+dz),
                      (ex,turn,ez+G*(ey-turn))]
    points.insert(0,(ex+shift,0,points[0][2]+G*points[0][1]))
    return points

def floor_path(job):
    """Turn the closet bend in plan, then use one graded turn onto the main."""
    x,y,_ = job['floor']
    dx = abs(job['outlet'][0]-x)
    if not dx:
        return [(x,y,0),main(job,y)]
    # Solve the 3D dot product between two pipes at the same grade.
    cosine = cos(radians(job['floor_turn']))*(1+G**2)-G**2
    length = dx/sqrt(1-cosine**2)
    end = main(job,y+length*cosine)
    return [(x,y,0),(x,y,end[2]+length*G),end]

def assemble(job,branches):
    d = job['floor'][2]
    inlet = floor_path(job)
    foot = inlet[-1]
    ties = sorted((b[-1] for b in branches),key=lambda p:p[1])
    runs = [('floor',d,inlet),('collector',d,[foot,*ties,job['outlet']])]
    vents = [job['external']]
    for (sx,sz,od),b in zip(job['wall'],branches):
        a = b[0][0]
        tap = (a,0,sz-abs(a-sx)*G)
        runs += [('arm',od,[(sx,0,sz),tap]),('drop',2.375,[tap,b[0]]),
                 ('branch',2.375,b),('riser',1.9,[tap,(a,0,60)])]
        vents.append(a)
    top = job['stack']
    start = min(vents)
    if job.get('choose_header'):
        # A short jog puts the two parallel stack legs inside one another.
        # Prefer direct alignment, then the shortest non-overlapping jog.
        anchors = [a for a in vents if a==top or abs(a-top)>=2.375]
        if anchors:
            start = min(anchors,key=lambda a:abs(a-top))
    stack = [(start,0,60)]
    if start!=top:
        stack.extend([(start,0,72),(top,0,72)])
    stack.append((top,0,96))
    runs += [('external vent',1.9,[(vents[0],0,0),(vents[0],0,60)]),
             ('header',2.375,[(a,0,60) for a in sorted(vents)]),
             ('stack',2.375,stack)]
    return runs

def bounds(job, kind, minimum=22.5):
    # Necessary limits for an unshifted lead. The shift can only consume more fall.
    lo = degrees(asin(sqrt(2)*N*sin(radians(minimum))-G))
    headroom = -main(job,0)[2]-job.get('envelope_od',2.875)/2
    hi = degrees(asin(min(1,headroom*sqrt(2)/(LENGTH[kind]*N))))
    return lo,hi

def solve(job, angles, kind, *, allow_shift=True, minimum=22.5, prune=False, trace=None, first_fit=False):
    from roll_check import audit
    from limits import exclude
    from functools import lru_cache
    rejected = Counter()

    @lru_cache(None)
    def skip(a, side, delta):
        return exclude(job,LENGTH[kind],G,minimum,a,side,delta)

    lo,hi=bounds(job,kind,minimum)
    if angles is None:
        grid = [i/10 for i in range(ceil(lo*10),floor(hi*10)+1)]
        angles = list(product(grid,repeat=2))
    else:
        angles = [(a,a) for a in angles]
    passed = set()
    counts = Counter()
    examples = {}
    best = None
    # First tie carries the floor vent to the eligible wall port.
    # Both lateral sides, tie stations and lane changes are search variables.
    stations = [(a,b) for a,b in product((26,32,38),(46,56,66)) if b-a>=14]
    shifts = [0]+([s*i/4 for s in (-1,1) for i in range(12,23)] if allow_shift else [])
    for first,last in stations:
        for s,t in product((-1,1),repeat=2):
            for wet,other in angles:
                if prune:
                    reason = skip(wet,s,0)
                    if reason:
                        rejected[reason] += len(shifts)
                        continue
                w = branch(job,first,s,wet,LENGTH[kind],0,0)
                for shift in shifts:
                    if prune:
                        reason = skip(other,t,shift)
                        if reason:
                            rejected[reason] += 1
                            continue
                    # A direct branch uses no lane-change fittings.
                    b = branch(job,last,t,other,LENGTH[kind],shift,last-12)
                    branches = [b,w] if job['wet_index']==1 else [w,b]
                    if branches[0][0][0]>=branches[1][0][0]:
                        continue
                    if prune and first_fit:
                        # Both drops occupy the same vertical range in this wall.
                        if branches[1][0][0]-branches[0][0][0]<job.get('envelope_od',2.875)-1e-7:
                            rejected['drop overlap']+=1
                            continue
                    runs = assemble(job,branches)
                    why,metrics = audit(job,runs,kind,minimum)
                    counts[why]+=1
                    if why!='pass':
                        examples.setdefault(why,dict(runs=runs,metrics=metrics))
                        continue
                    if trace is not None:
                        trace.add((first,last,s,t,wet,other,shift))
                    passed.add((wet,other))
                    score = (round(metrics['margin'],7),round(metrics['ceiling'],7),-abs(shift),-last,-first)
                    if best is None or score>best['score']:
                        best=dict(score=score,wet=wet,other=other,stations=[first,last],shift=shift,
                                  runs=runs,metrics=metrics)
                    if first_fit:
                        return dict(prefilter=rejected,counts=counts,best=best)
    return dict(prefilter=rejected,bounds=[lo,hi],counts=counts,passing_pairs=sorted(passed),best=best,rejected=examples)

if __name__=='__main__':
    import time
    results={}
    for label,angles,kind,opts in [
        ('flat',[0],'street',{}),('30',[30],'street',{}),('33',[33],'street',{}),
        ('45',[45],'street',{}),
        ('direct',[i/10 for i in range(0,901)],'street',dict(allow_shift=False)),
        ('hub',[i/10 for i in range(300,341)],'hub',{}),
        ('street',None,'street',{}),
    ]:
        start=time.perf_counter()
        row=solve(JOB,angles,kind,prune=label in ('street','hub','direct'),**opts)
        results[label]=dict(**row,kind=kind,seconds=time.perf_counter()-start)
        print(label, 'prefilter', row['prefilter'], 'audit', row['counts'], flush=True)
    # Sensitivity only. Catalog socket bottom + twice minimum wall is a lower bound.
    for od in (2.682,2.875):
        for kind in ('street','hub'):
            label=f'33-{kind}-{od}'
            row=solve(dict(JOB,envelope_od=od),[33],kind)
            results[label]=dict(**row,kind=kind,envelope_od=od)
            print(label,row['counts'],row['best'] and row['best']['metrics'])
    with open('roll-results.json','w') as f:
        json.dump(dict(job=JOB,results=results),f,indent=2)

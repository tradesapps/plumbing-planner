"""Joint LP in cut lengths and absolute bore locations, for #233.

The reference has no reach interval propagation or major/minor circle rule.
It optimizes the actual face ellipse. All contacts are nominal, numerical only.
"""
import json
import math
import subprocess
import tempfile
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy.optimize import linprog, brentq, minimize_scalar
from bay_reference import directions, lists, stop, verify

@lru_cache(None)
def face_maximum(g, lateral, angle=0):
    # Ellipse parameter, in the same quadrant as the center displacement.
    a=1.25
    # Determine the slope components from the actual direction. Resolve
    # an ellipse rim point in Y and Z, checking the two wood faces.
    dx,dy,dz=directions(g,(abs(angle),))[-1]
    uy,uz=abs(dy/dx),abs(dz/dx)
    norm=math.hypot(uy,uz)
    b=a/dx
    def negative(phi):
        along=b*math.sin(phi)/norm
        across=a*math.cos(phi)/norm
        y=uy*along-uz*across
        z=uz*along+uy*across
        return -max(math.hypot(.75*uy+y,.75*uz+z+abs(lateral)),
                    math.hypot(-.75*uy+y,-.75*uz+z+abs(lateral)))
    opt=minimize_scalar(negative,bounds=(0,math.pi/2),method="bounded",options={"xatol":1e-13})
    assert opt.success
    return max(-opt.fun,-negative(0),-negative(math.pi/2))

@lru_cache(None)
def available(g,diameter,theta):
    residual=lambda x:face_maximum(g,x,theta)-diameter/2
    if residual(0)>0:
        return None
    return brentq(residual,0,diameter/2,xtol=1e-14)

def solve(job, groups):
    # Variables at the tail of this vector are absolute Z coordinates at
    # openings, shared between the two adjacent sequences of pipe cuts.
    g=job["grade"]
    points=[{"x":0,"z":0}]+job["holes"]+[job["end"]]
    n=sum(map(len,groups))+len(groups)
    size=n+len(job['holes'])
    eq=np.zeros((2*len(groups),size))
    rhs=np.zeros(2*len(groups))
    bounds=[]
    chain=directions(g,sum(groups,()))
    offset=0
    for i,word in enumerate(groups):
        block=slice(2*i,2*i+2)
        mat=np.array(chain[offset:offset+len(word)+1]).T[[0,2]]
        offset+=len(word)
        eq[block,len(bounds):len(bounds)+len(word)+1]=mat
        lower=[]
        offsets=[]
        for a,b in zip((0,)+word,word+(0,)):
            lower.append(.75*((a!=0)+(b!=0)))
            offsets.append(stop[abs(a)]+stop[abs(b)])
        rhs[block]=np.array([points[i+1]['x']-points[i]['x'],0])-mat@offsets
        if i>0:
            eq[2*i+1,n+i-1]=1
            lower[0]+=2.5
        if i<len(groups)-1:
            eq[2*i+1,n+i]=-1
            lower[-1]+=2.5
        else:
            rhs[2*i+1]+=job["end"]["z"]
        bounds.extend((a,None) for a in lower)
    for i,h in enumerate(job["holes"]):
        w=available(g,h["diameter"],sum(sum(groups[:i+1],())))
        if w is None:
            return False
        bounds.append((h["z"]-w,h["z"]+w))
    res=linprog(np.zeros(size),A_eq=eq,b_eq=rhs,bounds=bounds,method="highs",
                options=dict(primal_feasibility_tolerance=1e-9))
    if res.status not in (0,2):
        raise RuntimeError(res.message)
    return res.success

def example(fall,positions,diameter=2.625,outlet=0):
    return dict(grade=fall,holes=[dict(x=16*(i+1),z=z,diameter=diameter)
                                 for i,z in enumerate(positions)],
                end=dict(x=16*(len(positions)+1),z=outlet))

def suite():
    # Include a deliberately narrow transition band and an entire unbroken
    # pipe crossing two openings whose allowed positions do not intersect.
    for z in (0,.03125,.057,.0577,.058,.059,.06,.063):
        yield f'straight-{z}',example(.375,[z]),2
    for z in (.9375,4.59375,9.03125,9.0625,9.25):
        yield f'offset-{z}',example(.375,[z]),4
    for centers in [(1,1.10),(1,1.12),(1,1.25),(1.5,1.5625),(1,2),(1.5,1.85)]:
        yield f'shared-{centers}',example(.375,centers),4
    for grade in (.3125,.375,.5):
        yield f'two-{grade}',example(grade,[3.5,-2]),6
    yield 'staggered',example(.375,[1.25,1.31,3.75],outlet=3.75),6
    yield 'tight',example(.375,[.02],diameter=2.5),4

def angles():
    for diameter,cap in [(3.5,4),(3.25,4),(3.5,6)]:
        yield f"return-{diameter}-{cap}",example(.375,[3.25,6.5,3.25],diameter),cap
    for offset in (3.125,3.25,3.50,4.5):
        yield f"diagonal-{offset}",example(.375,[offset],3.5,6.5),4

def run(angular=False):
    jobs=list(angles() if angular else suite())
    payload=[dict(job=j,elbows=k,lateral=True,angular=angular) for _,j,k in jobs]
    with tempfile.TemporaryDirectory() as tmp:
        src,dest=[Path(tmp)/p for p in ('jobs','plans')]
        src.write_text(json.dumps(payload))
        subprocess.run(['node_modules/.bin/vite-node','scripts/bay.ts',str(src),str(dest)],check=True)
        results=json.loads(dest.read_text())
    assert len(results)==len(jobs)
    visited=found=empty=0
    missed=[]
    max_error=0.
    unresolved=0
    for (key,job,cap),r in zip(jobs,results):
        candidates=lists(job['grade'],len(job['holes']),cap,angular)
        expected={g for g in candidates if solve(job,g)}
        open_groups = {tuple(map(tuple,g)) for g in r['check']['open']}
        assert r['check']['complete'] and expected <= open_groups,(key,expected-open_groups)
        assert not (r['check']['excluded'] and expected)
        actual={tuple(map(tuple,p['groups'])):p for p in r['paths']}
        assert actual.keys()<=expected,(key,actual.keys()-expected)
        assert len(actual)==len(r['paths']) and r['complete'] and len(candidates)==r['visited']
        if expected!=actual.keys():
            missed.append(dict(case=key,missing=list(expected-actual.keys()),unknowns=r["unresolved"]))
        unresolved+=r["unresolved"]
        visited+=len(candidates)
        found+=len(actual)
        empty+=not expected
        for groups,p in actual.items():
            holes=[dict(h,z=h['z']+d) for h,d in zip(job["holes"],p['offsets'])]
            max_error=max(max_error,verify(dict(job,holes=holes),groups,p['cuts']))
            radial=min(h['diameter']/2-face_maximum(job['grade'],d,sum(sum(groups[:i+1],())))
                       for i,(h,d) in enumerate(zip(holes,p['offsets'])))
            assert radial>=p['floor']-1e-10 and p['floor']>=0
    print(json.dumps(dict(jobs=len(jobs),partitions=visited,found=found,empty=empty,
                          maxEndError=max_error,unknowns=unresolved,misses=missed),indent=2))
    assert max_error<1e-8 and all(len(m["missing"])<=m["unknowns"] for m in missed)

if __name__=='__main__':
    import sys
    run('--angle' in sys.argv)

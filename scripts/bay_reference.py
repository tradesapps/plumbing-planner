"""Independent signed-product and LP reference for the centered crossing family.

Requires Python, SciPy and project node_modules. Run from the repo root.
This is a differential test, not a numerical infeasibility certificate.
"""
import json
import math
import subprocess
import tempfile
from functools import lru_cache
from itertools import combinations_with_replacement, product
from pathlib import Path

import numpy as np
from scipy.optimize import linprog

@lru_cache(None)
def directions(grade, bends):
    t = math.atan(grade/12)
    plane_x = (math.cos(t), -math.sin(t), 0.)
    heading = 0.
    path = [plane_x]
    for angle in bends:
        heading += angle
        theta = math.radians(heading)
        dx, dy, dz = plane_x[0]*math.cos(theta), plane_x[1]*math.cos(theta), math.sin(theta)
        if abs(heading) >= 90 or -dy*48 + 1e-13 < math.hypot(dx,dz):
            return None
        path.append((dx, dy, dz))
    return path

@lru_cache(None)
def lists(grade, crossings, cap, angular=False):
    # First enumerate unpartitioned strings, then insert all possible joist
    # positions, including multiple crossings on a single unbroken pipe.
    options = []
    for size in range(cap+1):
        for turns in product((22.5,45,-22.5,-45),repeat=size):
            if sum(turns) or directions(grade,turns) is None:
                continue
            straight = [j for j in range(size+1) if abs(sum(turns[:j]))<=(22.5 if angular else 0)]
            for split in combinations_with_replacement(straight,crossings):
                limits = (0,)+split+(size,)
                options.append(tuple(turns[i:j] for i,j in zip(limits,limits[1:])))
    return options

stop = {0:0, 22.5:.5, 45:1.5}

@lru_cache(None)
def can_fit(g,dx,dz,turns,inlet,outlet):
    # LP variables are actual cut lengths, partitioned at the bore center.
    before = (0,)+turns
    after = turns+(0,)
    matrix = np.array(directions(g,turns)).T[[0,2]]
    setbacks = [stop[abs(a)]+stop[abs(b)] for a,b in zip(before,after)]
    insertion = [.75*((a!=0)+(b!=0)) for a,b in zip(before,after)]
    if not inlet:
        insertion[0] += 2.5
    if not outlet:
        insertion[-1] += 2.5
    rhs = np.array([dx,dz])-matrix@setbacks
    sol = linprog(np.ones(len(before)), A_eq=matrix, b_eq=rhs,
                  bounds=[(i,None) for i in insertion],method='highs',
                  options=dict(primal_feasibility_tolerance=1e-9))
    if sol.status not in (0,2):
        raise ValueError(sol.message)
    return sol.success

def test(job,groups):
    pts = [dict(x=0,z=0)]+job['holes']+[job['end']]
    return all(can_fit(job['grade'],b['x']-a['x'],b['z']-a['z'],word,i==0,i==len(groups)-1)
               for i,(word,a,b) in enumerate(zip(groups,pts,pts[1:])))

def verify(job,groups,cuts):
    # Direct three-dimensional assembly from socket depths. Check each cut at
    # its traversed stations and recover the end, including elevation.
    turns=sum(groups,())
    assert len(cuts)==len(turns)+1
    start=np.zeros(3)
    for i,(axis,cut,a,b) in enumerate(zip(directions(job['grade'],turns),cuts,(0,)+turns,turns+(0,))):
        u=np.array(axis)
        end=start+u*(stop[abs(a)]+cut+stop[abs(b)])
        face0=start+u*(stop[abs(a)]+.75*(a!=0))
        face1=end-u*(stop[abs(b)]+.75*(b!=0))
        assert (face1-face0)@u>=-1e-8
        for h,hole in enumerate(job['holes']):
            if sum(map(len,groups[:h+1]))!=i:
                continue
            d=(hole['x']-face0[0])/u[0]
            assert d>=2.5-1e-8 and (face1-face0)@u-d>=2.5-1e-8
            assert abs((face0+d*u)[2]-hole['z'])<1e-8
        start=end
    x=job['end']['x']
    return np.linalg.norm(start-[x,-x*job['grade']/12,job['end']['z']])

def cases():
    planted=json.loads(Path('tests/bay/planted.json').read_text())
    for key,value in planted.items():
        yield key,value['job']
    for g,count in product([.25,.3125,.375,.5,.75],range(4)):
        for shift in (0.,.125,3.75,8.5,14.):
            holes=[dict(x=16*(i+1),z=shift*(-1)**i,diameter=2.625) for i in range(count)]
            yield f"{g}/{count}/{shift}",dict(grade=g,holes=holes,end=dict(x=16*(count+1),z=shift if count==0 else 0.))

def run():
    jobs=dict(cases())
    payload=[dict(job=j,elbows=6) for j in jobs.values()]
    with tempfile.TemporaryDirectory() as tmp:
        src,dest=[Path(tmp)/p for p in ('jobs','plans')]
        src.write_text(json.dumps(payload))
        subprocess.run(['node_modules/.bin/vite-node','scripts/bay.ts',str(src),str(dest)],check=True)
        results=json.loads(dest.read_text())
    assert len(results)==len(jobs)
    visited=found=empty=0
    errors=[]
    worst=0.
    for (key,job),r in zip(jobs.items(),results):
        candidates=lists(job['grade'],len(job['holes']),6)
        expected={g for g in candidates if test(job,g)}
        open_groups = {tuple(map(tuple,g)) for g in r['check']['open']}
        assert r['check']['complete'] and expected <= open_groups,(key,expected-open_groups)
        assert not (r['check']['excluded'] and expected)
        actual={tuple(map(tuple,p['groups'])):p['cuts'] for p in r['paths']}
        if (expected!=actual.keys() or len(actual)!=len(r['paths']) or len(candidates)!=r['visited']
                or not r['complete'] or r['uncertain']):
            errors.append(dict(case=key,missing=list(expected-actual.keys())[:2],
                               extra=list(actual.keys()-expected)[:2],visits=[len(candidates),r['visited']],uncertain=r['uncertain']))
        visited+=len(candidates)
        found+=len(actual)
        empty+=not expected
        for groups,cuts in actual.items():
            worst=max(worst,verify(job,groups,cuts))
    print(json.dumps(dict(jobs=len(jobs),signedPartitions=visited,feasible=found,empty=empty,
                          uniqueLPs=can_fit.cache_info().misses,maxEndError=worst,disagreements=errors),indent=2))
    assert not errors and worst<1e-8

if __name__=='__main__':
    run()

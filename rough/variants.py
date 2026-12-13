"""Deterministic stress cases for one wet-vent strategy, in inches."""
import json
from collections import Counter
from math import floor, dist
from rolled import JOB, solve, floor_path

def vary(name, group, *, width=16, grid=0, studs=0, washer=0, lav=0,
         wc_x=0, wc_y=0, stack=0, shower=0):
    # Center the baseline bay at X=51 for both spacings, then translate the grid.
    x0=51-width/2+grid
    main=JOB['outlet'][0]
    left=x0+width*floor((main-x0)/width)
    wall=[(x+delta,z,d) for (x,z,d),delta in zip(JOB['wall'],(washer,lav))]
    x,y,d=JOB['floor']
    job=dict(JOB,wall=wall, floor=(x+wc_x,y+wc_y,d),bay=(left,left+width),
             stud_origin=studs,stack=JOB['stack']+stack,external=JOB['external']+shower)
    return dict(name=name,group=group,job=job)

def cases():
    for width in (16,19.2):
        for grid in range(-4,5):
            yield vary(f'{width:g} / {grid:+}', 'joist',width=width,grid=grid)
    for n in (-2,-1,1,2):
        yield vary(f'Studs {n:+}','stud',studs=n)
    for name,deltas in [('washer',(-4,-2,2,4)),('lav',(-4,-2,2,4)),
                        ('wc_y',(-4,-2,2,4)),('wc_x',(-2,-1,1,2)),
                        ('stack',(-16,16,32)),('shower',(-32,-16,16))]:
        for n in deltas:
            yield vary(f'{name} {n:+}',name,**{name:n})
    for n in (-16,16):
        yield vary(f'Adjacent {n:+}','crossing',wc_x=n)
    for n in (-1,1):
        yield vary(f'Combined {n:+}','combined',grid=n,washer=2*n,lav=2*n,
                   wc_y=2*n,stack=16*n)

def preflight(job):
    left,right=job['bay']
    x=job['floor'][0]
    if not left<x<right:
        return 'crossing exceeds bore limit' if job['floor'][2]>9.25/3 else 'crossing unmodeled'
    for label,pos in [('main',job['outlet'][0]),('toilet',x)]:
        if min(pos-left,right-pos)<2.75:
            return label+' envelope hits joist'
    for label,(pos,_,od) in zip(('washer','lavatory'),job['wall']):
        rel=pos-job['stud_origin']
        if abs(rel-round(rel/job['stud'])*job['stud'])<.75+od/2:
            return label+' port hits stud'
    for label,pos,od in [('stack',job['stack'],2.375),('shower vent',job['external'],1.9)]:
        rel=pos-job['stud_origin']
        if abs(rel-round(rel/job['stud'])*job['stud'])<.75+od/2:
            return label+' hits stud'
    for pos,_,od in job['wall']:
        if abs(pos-job['external'])<(od+1.9)/2:
            return 'wall port hits shower vent'

def run(case,choose_header=True):
    job=case['job']
    reason=preflight(job)
    if reason:
        return dict(**case,status=reason)
    turns=[45,22.5] if job['floor'][0]!=job['outlet'][0] else [None]
    reasons=Counter()
    for turn in turns:
        trial=dict(job,floor_turn=turn,choose_header=choose_header)
        if turn and dist(*floor_path(trial)[1:])<4+{45:1.75,22.5:.8125}[turn]:
            reasons['insufficient elbow spacing']+=1
            continue
        row=solve(trial,None,'street',prune=True,first_fit=True)
        if row['best']:
            return dict(**case,status='fit',turn=turn,plan=row['best'])
        reasons.update(row['counts'] or row['prefilter'])
    return dict(**case,status='no layout in search',reasons=reasons)

if __name__=='__main__':
    results=[]
    for case in cases():
        row=run(case)
        initial=run(case,False)
        row['initial_status']=initial['status']
        row['initial_reasons']=initial.get('reasons',{})
        if initial['status']=='fit' and row['status']!='fit':
            raise AssertionError(case)
        results.append(row)
        print(row['name'],row['status'],row.get('turn'),row.get('reasons',''),flush=True)
    with open('variants.json','w') as f:
        json.dump(results,f,indent=1)

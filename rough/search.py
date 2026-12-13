"""Inches. Wall along X, joists along Y, Z up from joist tops."""
from itertools import permutations, product
from collections import Counter
from math import dist, floor
import json, time

# Approximate benchmark ports, deliberately separate from routing logic
BATH = dict(wall=[(24,24,2.375),(66,24,1.9)], floor=(54,16,3.5),
            outlet=(54,72,-5.25), external=70, stack=52, stud=16)
CASES = [(16,-5),(16,-4),(16,-6),(19.2,-5),(19.2,-12),(19.2,-14)]

def build(job, drops, trunk, order,return_x):
    x,y,od = job['floor']
    u,v,z = job['outlet']
    runs = []
    def add(name,d,*points):
        runs.append((name,d,points))
    # 45 degree offsets in plan. Accumulate grade backwards from fixed endpoint.
    path = [(x,y)]
    if trunk != x:
        path.append((trunk,y+abs(trunk-x)))
    ties = {}
    for i,a in enumerate(order):
        if a != trunk:
            ties[a]=(trunk,y+14+14*i)
            path.append(ties[a])
    if trunk != u:
        path.append((trunk,v-10-abs(u-trunk)))
        path.append((u,v-10))
    path.append((u,v))
    levels = {path[-1]:z}
    for a,b in zip(path[::-1][1:],path[::-1]):
        levels[a]=levels[b]+dist(a,b)/48
    def point(p):
        return (*p,levels[p])
    foot=point(path[0])
    add('floor',od,(x,y,0),foot)
    add('collector',od,*map(point,path))
    risers=set(drops)
    q=return_x
    if x not in risers:
        h=abs(x-q)
        turn=(q,y-h,foot[2]+h*2**.5/48)
        end=(q,0,turn[2]+turn[1]/48)
        add('return vent',2.375,foot,*([turn] if h else []),end)
    for a in sorted(risers):
        group=[p for p,b in zip(job['wall'],drops) if b==a]
        d=max(p[2] for p in group)
        if a==x:
            target=foot
        else:
            target=point(ties[a])
        h=abs(a-target[0])
        bend=(a,target[1]-h,target[2]+h*2**.5/48)
        base=(a,0,bend[2]+bend[1]/48)
        add('branch',d,base,*([bend] if h else []),target)
        joins=[]
        for sx,sz,diam in group:
            joint=(a,0,min(p[1]-abs(p[0]-a)/48 for p in group))
            add('arm',diam,(sx,0,sz),joint)
            joins.append(joint)
        add('drop',d,*sorted(set(joins), reverse=True),base)
        add('riser',1.9,max(joins),(a,0,60))
    if x not in risers:
        add('riser',2.375,end,(q,0,60))
    add('external vent',1.9,(job['external'],0,0),(job['external'],0,60))
    nodes=sorted(risers|{q,job['external']})
    add('header',2.375,*[(a,0,60) for a in nodes])
    add('stack',2.375,(q,0,60),*([(q,0,72),(job['stack'],0,72+abs(q-job['stack']))] if q!=job['stack'] else []),(job['stack'],0,96))
    return runs

def search(job,spacing,offset):
    from verify import check
    start=time.perf_counter()
    x=job['floor'][0]
    left=offset+spacing*floor((x-offset)/spacing)
    slots=[x+i for i in range(-18,19) if left<x+i<left+spacing]
    counts=Counter()
    best={}
    examples={}
    positions=sorted(slots+[a+.5 for a in slots if a+.5<left+spacing])
    for drops in product(positions,repeat=len(job['wall'])):
        if list(drops)!=sorted(drops):
            continue
        for trunk in slots:
            if trunk in drops and trunk!=x or 0<abs(trunk-x)<3:
                continue
            for order in permutations(sorted(set(drops)-{x})):
                for q in ([x] if x in drops else [x,x-3,x+3,x-4,x+4]):
                    if x not in drops and any(abs(a-q)<2.375 for a in drops): continue
                    runs=build(job,drops,trunk,order,q)
                    why,gap=check(job,runs,left,left+spacing)
                    key=('shared' if len(set(drops))==1 else 'separate')+('/wet' if x in drops else '/dry')+('/straight' if trunk==x else '/offset')
                    row=dict(return_x=q,drops=drops,trunk=trunk,order=order,runs=runs)
                    counts[why]+=1
                    if why!='pass':
                        examples.setdefault(why,row)
                        continue
                    length=sum(dist(a,b) for _,_,ps in runs for a,b in zip(ps,ps[1:]))
                    score=(round(min(gap,1),4),-round(length,4))
                    if key not in best or score>best[key]['score']:
                        best[key]=dict(**row,score=score,gap=gap)
    return dict(spacing=spacing,offset=offset,counts=counts,best=best,rejections=examples,
                seconds=round(time.perf_counter()-start,3))

if __name__=='__main__':
    results=[search(BATH,*c) for c in CASES]
    for r in results:
        print(r['spacing'],r['offset'],r['counts'],list(r['best']))
    with open('results.json','w') as f:
        json.dump(results,f,indent=1)

"""Independent segment and connectivity checks on the emitted geometry."""
from math import dist,hypot
from collections import defaultdict
from itertools import combinations

def sub(a,b):
    return tuple(x-y for x,y in zip(a,b))

def dot(a,b):
    return sum(x*y for x,y in zip(a,b))

def distance(a,b,c,d):
    # Constrained quadratic minimum on the unit square, edges plus interior.
    u,v,w=sub(b,a),sub(d,c),sub(a,c)
    A,B,C,D,E=dot(u,u),dot(u,v),dot(v,v),dot(u,w),dot(v,w)
    def clip(t):
        return max(0,min(1,t))
    pairs=[(0,clip(E/C)),(1,clip((E+B)/C)),(clip(-D/A),0),(clip((B-D)/A),1)]
    det=A*C-B*B
    if det>1e-10:
        s,t=(B*E-C*D)/det,(A*E-B*D)/det
        if 0<s<1 and 0<t<1:
            pairs.append((s,t))
    return min(sum((i+s*j-t*k)**2 for i,j,k in zip(w,u,v)) for s,t in pairs)**.5

def check(job,runs,left,right, *, wet_span=None):
    edges=[]
    air=defaultdict(set)
    gap=100
    graph=defaultdict(set)
    drains=defaultdict(set)
    for name,d,ps in runs:
        for x,y,z in ps:
            if z<0:
                room=min(x-left,right-x)-.75-d/2
                if room<0: return 'joist',0
                gap=min(gap,room)
                if z-d/2 < -9.25 or z+d/2>0: return 'depth',0
        for a,b in zip(ps,ps[1:]):
            if a==b: return 'zero length',0
            if a[0]==b[0] and a[1]==b[1]==0 and max(a[2],b[2])>0:
                relative=a[0]-job.get('stud_origin',0)
                room=abs(relative-round(relative/job['stud'])*job['stud'])-.75-d/2
                if room<0: return 'stud',0
                gap=min(gap,room)
            if name in ('collector','branch','arm','drop','floor'):
                if a[2]-b[2]+1e-8<hypot(a[0]-b[0],a[1]-b[1])/48:
                    return 'slope',0
                drains[a].add(b)
            # Only the declared first collector segment may lead to the wet takeoff.
            if name=="collector" and (a,b)==wet_span:
                air[a].add(b)
            if name in ("return vent","riser","external vent","header","stack","vent link"):
                air[a].add(b)
                air[b].add(a)
            elif name in ("branch","drop"):
                air[b].add(a)
            graph[a].add(b)
            graph[b].add(a)
            edges.append((a,b,d/2,name))
    for (a,b,r,n),(c,d,s,m) in combinations(edges,2):
        if a in (c,d) or b in (c,d): continue
        if n==m=='header': continue
        # Bounding boxes give a conservative early out.
        if any(max(i,j)+r+s+gap<min(k,l) or max(k,l)+r+s+gap<min(i,j)
               for i,j,k,l in zip(a,b,c,d)): continue
        room=distance(a,b,c,d)-r-s
        if room < -1e-7: return 'collision',0
        gap=min(gap,room)
    def reachable(start,network):
        todo=[start]
        seen=set()
        while todo:
            p=todo.pop()
            if p not in seen:
                seen.add(p)
                todo.extend(network.get(p,()))
        return seen
    ports=[(x,0,z) for x,z,_ in job['wall']]+[(*job['floor'][:2],0)]
    if any(job['outlet'] not in reachable(p,drains) for p in ports):
        return 'drain disconnected',0
    if set(graph)-reachable((job['stack'],0,96),graph) or (job['external'],0,0) not in graph:
        return 'disconnected',0
    taps=[ps[-1] for name,_,ps in runs if name in ("floor","arm")]+[(job["external"],0,0)]
    if any((job["stack"],0,96) not in reachable(t,air) for t in taps):
        return "vent disconnected",0
    return 'pass',gap

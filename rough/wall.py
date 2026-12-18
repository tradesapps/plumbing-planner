"""Connect wall and floor on the same coordinates. Inches, Z up, wall at Y=0."""
from collections import Counter
from itertools import product, combinations
from math import dist
from time import perf_counter

from connections import feeds
from crossing import lanes, rise_budget
from offsets import OD
from rolled import JOB, G, main
from variants import preflight
from blocking import clearance
from wall_check import audit_wall
from verify import distance


def benchmark(**changes):
    """A scenario, not a survey. Keep unknowns separate from observed services."""
    job = dict(JOB, ports=['washer','lavatory'], wall=[(24,10,2.375),(66,24,1.9)], eligible=[False,True],
               stud_origin=0, stud_depth=3.5, board=96, pad=.156, stub=.25,
               vent_level=54, drain_entry=22.5, vent_entry=45,
               stations=[26,32,38,46,56], wall_edges=(0,144))
    del job['wet_index']
    return dict(job, **changes)


def nearest_stud(job,x):
    k=x-job['stud_origin']
    return abs(k-round(k/job['stud'])*job['stud'])


def header(job, sources):
    """Join each air source to a graded header, trying alternative stack pickups."""
    xs = sorted(p[-1][0] for n,s,p in sources)
    if any(b-a<3 for a,b in zip(xs,xs[1:])):
        return
    target=job['stack']
    for x in sorted(xs, key=lambda t:abs(t-target)):
        if 0<abs(x-target)<4:
            continue
        joins={u:(u,0,60-abs(u-x)*G) for u in xs}
        stack = [joins[x]]
        if x!=target:
            stack.extend([(x,0,72),(target,0,72+abs(target-x)*G)])
        stack.append((target,0,96))
        yield [(n,s,p+[joins[p[-1][0]]]) for n,s,p in sources]+[
            ('header',2,list(joins.values())),('stack',2,stack)]


def returns(job, drop, start):
    """Try a straight riser or pass below an arm and rise beyond its port."""
    x,_,z=start
    barrier=job['external']
    if all((x-drop)*(x-port[0])>0 for port in job['wall']):
        yield [start]
        return
    for sx,sz,od in job['wall']:
        if (x-drop)*(sx-x)<=0:
            continue
        direction=1 if sx>x else -1
        for step in (4,6,8,10,12):
            end=sx+direction*step
            if not job['wall_edges'][0]<end<job['wall_edges'][1]:
                continue
            if (x-barrier)*(end-barrier)<=0:
                continue
            if nearest_stud(job,end)<.75+OD[1.5]/2+job['pad']:
                continue
            # Two long sweep faces plus a straight stub.
            height=z+5.5+job['stub']
            rise=height+abs(end-x)*G
            # Both runs rise toward the fixture at the same grade. Check
            # vertical space where they overlap, then replay true 3D distance.
            if sz-abs(x-sx)*G-height >= (OD[1.5]+od)/2+2*job['pad']:
                yield [start,(x,0,height),(end,0,rise)]


def wall_options(job, supply, vent=None):
    """Connect each arm to a drop. Vent a lower arm before it reaches a shared stack."""
    common = vent is not None
    feeds_by_port = [supply[0]]*2 if common else supply
    taps=[]
    for (sx,sz,od),ps in zip(job['wall'],feeds_by_port):
        x=ps[0][0]
        taps.append((x,0,sz-abs(x-sx)*G))
    low,high=sorted(range(2),key=lambda i:taps[i][2])
    if common and taps[high][2]-taps[low][2]<5:
        return
    runs=[]
    sources=[('external',1.5,[(job['external'],0,0)])]
    for i, (sx,sz,od) in enumerate(job['wall']):
        size=next(k for k,v in OD.items() if v==od)
        ps=[(sx,0,sz)]
        if common and i==low:
            direction=1 if taps[i][0]>sx else -1
            options=[v for v in (6,8,10,12) if v+6<=abs(taps[i][0]-sx) and
                     nearest_stud(job,sx+direction*v)>=.75+OD[1.5]/2+job['pad']]
            if not options:
                return
            step=options[0]
            ps.append((sx+direction*step,0,sz-step*G))
        ps.append(taps[i])
        runs.append(('arm'+str(i),size,ps))
        sources.append(('air'+str(i),1.5,[ps[1]]))
    for i,ps in enumerate(supply):
        drop=[taps[high],taps[low]] if common else [taps[i]]
        runs.extend([('drop'+str(i),2,drop+[ps[0]]),('feed'+str(i),2,ps)])
    if not common:
        for top in header(job,sources):
            yield runs+top
        return
    runs.append(('dry',1.5,vent))
    for turn in returns(job,supply[0][0][0],vent[0]):
        for top in header(job,sources+[('return',1.5,turn)]):
            yield runs+top


def relation(first,second):
    """Detect a change of side, including a crossing exactly at a bend."""
    def at(path,y):
        for a,b in zip(path,path[1:]):
            if a[1]<=y<=b[1]:
                t=(y-a[1])/(b[1]-a[1])
                return a[0]+t*(b[0]-a[0]), a[2]+t*(b[2]-a[2])

    stop=min(first[-1][1],second[-1][1])
    previous=touch=None
    for y in sorted({p[1] for p in first+second if p[1]<=stop}):
        x,z=at(first,y)
        u,w=at(second,y)
        delta=x-u
        point=(x,y,z,w)
        if abs(delta)<1e-8:
            touch=point
            continue
        if previous and previous[0]*delta<0:
            gap,last=previous
            t=gap/(gap-delta)
            hit=touch or tuple(a+t*(b-a) for a,b in zip(last,point))
            return ('first above' if hit[2]>hit[3] else 'second above'),hit
        previous=(delta,point)
        touch=None
    return 'uncrossed',None


def candidates(job, station, role):
    if role=='wet':
        # Street returns allow two 2-inch leads where hub returns run out of rise.
        yield from feeds(dict(job,envelope_od=OD[2]+2*job['pad']),station)
        return
    size=1.5 if role=='dry' else 2
    # Uniform half-degree scan. This remains a bounded sample, not a continuous proof.
    # Use the same rolls for both roles so the search does not encode a role angle.
    angles=tuple(i/2 for i in range(1,180))
    for side,direction in product((-1,1),repeat=2):
        for row in lanes(job,size,station,angles,job['pad'],job['stub'],
                         side,direction,(45,22.5),(0,5),straight=True):
            yield row['path']


def ranked_pairs(first,second):
    """Explore nearby options on both lines before advancing either list alone."""
    for score in range(len(first)+len(second)-1):
        low=max(0,score-(len(second)-1))
        high=min(score,len(first)-1)
        for i in range(low,high+1):
            j=score-i
            yield first[i],second[j]


def solve(job, *, family=None, crossing=None, ties=None, straight=False, limit=400, pair_limit=220000):
    """Search for witnesses. No score bonus for photographic resemblance.

    Each family gets a bounded number of full replays. Return one witness per
    family, with strict failures preserved on each witness.
    """
    start=perf_counter()
    report=dict(job=job,pins=dict(family=family,crossing=crossing,ties=ties,straight=straight),
                results={},counts={},limit=limit,pair_limit=pair_limit)
    if family not in (None,'shared','separate') or crossing not in (None,'dry above','drain above','uncrossed'):
        raise ValueError('Unknown pin')
    if family=='separate' and crossing in ('dry above','drain above'):
        raise ValueError('No independent dry line in the separate family')
    if min(limit,pair_limit)<1 or min(job['pad'],job['stub'])<0:
        raise ValueError('Invalid budget or allowance')
    reason=preflight(job)
    if reason:
        return dict(report,blocked=reason)
    if abs(job['floor'][0]-job['outlet'][0])>1e-7:
        return dict(report,blocked='requires a shifted main')
    if clearance(*job['outlet'][1:],job['board'])<.25:
        return dict(report,blocked='blocking')
    if ties is None:
        pairs=sorted(combinations(sorted(job['stations']),2),
                     key=lambda pair:(pair[1],pair[0]))
    else:
        pairs=[ties]
    pool={}
    def paths(y,role):
        if (y,role) not in pool:
            def cost(ps):
                return (len(ps),sum(dist(a,b) for a,b in zip(ps,ps[1:])))
            pool[y,role]=sorted(candidates(job,y,role),key=cost)
        return pool[y,role]
    for mode in ([family] if family else ['separate','shared']):
        shared=mode=='shared'
        counts=Counter()
        results={}
        report['counts'][mode]=counts
        report['results'][mode]=results
        if crossing in ('dry above','drain above') and not shared:
            counts['pin excludes family']+=1
            continue
        if shared:
            left,right=job['bay']
            xs=[p[0] for p in job['wall']]
            if straight and min(xs)<=left and max(xs)>=right:
                counts['straight riser intersects arm']=1
                continue
            if crossing=='dry above' and rise_budget(job,1.5,job['pad'],job['stub'])['room']<0:
                counts['insufficient crossing depth']=1
                continue
            # A graded arm changes height by at most the port spacing / 48
            # relative to its neighbor, for any common drop location.
            a,b=job['wall']
            if abs(a[1]-b[1])+abs(a[0]-b[0])*G < 3.59375+1.9375+job['stub']:
                counts['tee spacing']=1
                continue
        orders=[None] if shared else [i for i,eligible in enumerate(job['eligible']) if eligible]
        if not orders:
            counts['no eligible wet source']+=1
            continue
        for (first,last),wet in product(pairs,orders):
            if first<=job['floor'][1] or last-first<6 or last>=job['outlet'][1]:
                counts['station spacing']+=1
                continue
            bottom=main(job,job['floor'][1])
            base=[('wc',3,[(*job['floor'][:2],0),bottom]),
                  ('main',3,[bottom,main(job,first),main(job,last),job['outlet']])]
            lo=paths(last,'drain' if shared else 'wet')
            hi=paths(first,'dry' if shared else 'wet')
            radius=(OD[2]+OD[1.5 if shared else 2])/2+2*job['pad']
            for a,b in ranked_pairs(lo,hi):
                if counts['pairs']>=pair_limit:
                    break
                counts['pairs']+=1
                if abs(a[0][0]-b[0][0]) < radius:
                    continue
                if shared:
                    if not next(returns(job,a[0][0],b[0]),None):
                        counts['no wall return']+=1
                        continue
                if not shared:
                    supply=[a,b] if wet==1 else [b,a]
                    # Crossing the other vertical drop in a single wall plane is impossible.
                    if any((ps[0][0]-other[0][0])*(job['wall'][i][0]-other[0][0])<=0
                           for i,(ps,other) in enumerate((supply,supply[::-1]))):
                        continue
                # Classify only after both lines are generated. The complete
                # 3D replay checks non-crossing pairs and projections at bends too.
                rel,hit=relation(a,b)
                if shared:
                    rel={'first above':'drain above','second above':'dry above'}.get(rel,rel)
                if crossing and rel!=crossing:
                    continue
                if hit and abs(hit[2]-hit[3])<radius:
                    counts['crossing depth']+=1
                    continue
                if any(distance(p,q,u,v)<radius-1e-7 for p,q in zip(a,a[1:]) for u,v in zip(b,b[1:])):
                    counts['floor interference']+=1
                    continue
                for wall in wall_options(job,[a] if shared else supply,b if shared else None):
                    if straight and any(n=='return' and len(ps)>2 for n,s,ps in wall):
                        continue
                    counts['replays']+=1
                    status,metrics=audit_wall(job,base+wall)
                    counts[status]+=1
                    if status=='connected':
                        results[rel]=dict(relation=rel,crossing=hit,ties=(first,last),
                                          wet=wet,runs=base+wall,metrics=metrics)
                        break
                    if counts['replays']>=limit:
                        break
                if counts['replays']>=limit or results:
                    break
            if results:
                break
            if counts['replays']>=limit or counts['pairs']>=pair_limit:
                counts['budget exhausted']+=1
                break
    report['seconds']=perf_counter()-start
    return report

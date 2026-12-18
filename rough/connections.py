"""Bounded topology and lane search. Coordinates in inches. See CONNECTIONS.md."""
from collections import Counter
from itertools import permutations, product
from math import ceil, dist, floor, sqrt

from limits import exclude, window
from roll_check import audit
from rolled import assemble, branch, floor_path, G, LENGTH, N
from variants import preflight
from verify import distance

MINIMUM = 22.5
# Street elbow inserted into an equal-size 2-inch wye (600 + 323 - insertion).
SECOND_LEAD = 3.625 + 2.125 - (1.8125-.125)/2


def strategies(job, eligible):
    """Choose a receiving line and an air path before geometry generation.

    The two wall discharges can stay separate, merge at the wall or merge
    under the floor. Do not route a non-bathroom discharge through a wet vent.
    """
    reasons = {}
    orders = []
    for order in permutations(range(len(job['wall']))):
        if order[0] in eligible:
            orders.append(order)
        else:
            reasons[f'wet via port {order[0]}'] = 'ineligible discharge'
    if not set(range(len(job['wall']))) <= set(eligible):
        reasons['shared wet'] = 'ineligible discharge on common wet path'

    # Shared wall arms form a continuous barrier between their ports in
    # the single wall plane. A separate straight dry riser cannot cross it.
    left,right = job['bay']
    xs = [p[0] for p in job['wall']]
    if min(xs) <= left+.75 and max(xs) >= right-.75:
        reasons['shared dry'] = 'arm spans all dry riser positions in bay'

    # Two successive graded parallel approaches consume headroom additively.
    # Use the shortest catalog legs, zero offsets and no installation buffer.
    combined = LENGTH['street']+SECOND_LEAD
    if window(job,combined,G,MINIMUM) is None:
        reasons['below floor'] = 'two rolled entries exceed available rise'
    return orders,reasons


def shifted(points, delta, end):
    """Prepend an opposed pair of 45s to a parallel feed, working upstream."""
    x,_,z = points[0]
    tilt = (sqrt(2)-1)*G
    span = abs(delta)/sqrt(1-tilt**2)
    start = end-span*(1-G*tilt)/N
    if start<4.75 or points[1][1]-end<3:
        return None
    extra = span*tilt*N
    return [(x+delta,0,z+extra),(x+delta,start,z+extra-G*start),
            (x,end,z-G*end),*points[1:]]


def feeds(job,station):
    """Sample the available roll interval, both sides, and 0–2 lane changes."""
    left,right = job['bay']
    radius = job.get('envelope_od',2.875)/2
    length = LENGTH['street']
    bound = window(job,length,G,MINIMUM)
    if not bound:
        return
    low,high = ceil(bound[0]*10),floor(bound[1]*10)
    angles = [i/10 for i in sorted({low,(low+high)//2,high})]
    moves = [d*s/2 for d in range(6,14) for s in (-1,1)]
    # Each change consumes fall regardless of travel direction.
    paths = [()]+[((a,y),) for a in moves for y in (12,station-12)]
    paths += [((a,station-12),(b,10)) for a,b in product(moves,repeat=2) if a*b<0]
    for path in paths:
        total = sum(abs(d) for d,_ in path)
        cap = window(job,length,G,MINIMUM,total)
        if not cap:
            continue
        for roll in angles:
            if roll>cap[1]+1e-8:
                continue
            for side in (-1,1):
                delta = sum(d for d,_ in path)
                if exclude(job,length,G,MINIMUM,roll,side,delta):
                    continue
                ps = branch(job,station,side,roll,length,0,0)
                for amount,end in path:
                    ps = shifted(ps,amount,end)
                    if ps is None:
                        break
                if ps is None or any(min(x-left,right-x)<.75+radius for x,_,_ in ps):
                    continue
                yield ps


def vent_choices(job,runs):
    """One common header or merge either adjacent pair first at a lower level."""
    yield 'common',runs
    header = next(p for k,_,p in runs if k=='header')
    for i in range(2):
        pair = header[i:i+2]
        single = header[2 if i==0 else 0]
        for trunk in pair:
            if 0<abs(trunk[0]-job['stack'])<2.375:
                continue
            low = [(x,0,54) for x,_,_ in pair]
            changed=[]
            for name,d,ps in runs:
                if name in ('stack','header'):
                    continue
                if ps[-1] in pair:
                    ps = [*ps[:-1],(ps[-1][0],0,54)]
                changed.append((name,d,ps))
            stack = [trunk]
            if trunk[0]!=job['stack']:
                stack.extend([(trunk[0],0,72),(job['stack'],0,72)])
            stack.append((job['stack'],0,96))
            changed.extend([('header',2.375,low),
                            ('vent link',2.375,[(trunk[0],0,54),trunk]),
                            ('header',2.375,[trunk,single]),('stack',2.375,stack)])
            yield f'pair {i} first',changed


def usable(job,b):
    """Reject a feed that intersects fixed floor piping or the shower riser."""
    inlet = floor_path(job)
    for a,c in zip(b,b[1:]):
        for u,v in zip(inlet,inlet[1:]):
            if distance(a,c,u,v)<3.4375-1e-7:
                return False
    return abs(b[0][0]-job['external'])>=1.4375+.95


def explore(job,eligible,*,paired_first=False,limits=(2,2)):
    orders,screen = strategies(job,eligible)
    result=dict(screen=screen,counts=Counter())
    reason=preflight(job)
    if reason:
        return dict(**result,status=reason)
    if not orders:
        return dict(**result,status='no eligible wet source')
    # A fixed vertical riser between a port and the entire floor bay
    # intersects its arm for every available drop in this single-plane family.
    for x,_,_ in job['wall']:
        if x<job['external']<job['bay'][0] or x>job['external']>job['bay'][1]:
            return dict(**result,status='external riser cuts off wall port')
    turns=[None] if job['floor'][0]==job['outlet'][0] else [45,22.5]
    for turn in turns:
        trial=dict(job,choose_header=True,floor_turn=turn)
        if turn and dist(*floor_path(trial)[1:])<4+{45:1.75,22.5:.8125}[turn]:
            result['counts']['floor takeoff']+=1
            continue
        pool={}
        def options(y):
            if y not in pool:
                pool[y]=[b for b in feeds(trial,y) if usable(trial,b)]
            return pool[y]
        for order in orders:
            trial['wet_index']=order[0]
            for first,last in product((26,32,38),(46,56,66)):
                if last-first<14 or first-floor_path(trial)[-1][1]<9:
                    continue
                for a,b in product(options(first),options(last)):
                    # Limits apply to upstream and downstream offset counts.
                    if len(a)>3+2*limits[0] or len(b)>3+2*limits[1]:
                        continue
                    pair=[a,b] if order[0]==0 else [b,a]
                    if pair[1][0][0]-pair[0][0][0]<2.875:
                        result['counts']['drop spacing']+=1
                        continue
                    routes=assemble(trial,pair)
                    choices=list(vent_choices(trial,routes))
                    if paired_first:
                        choices=choices[1:]+choices[:1]
                    for label,runs in choices:
                        status,metrics=audit(trial,runs,'street',MINIMUM)
                        result['counts'][status]+=1
                        if status=='pass':
                            return dict(**result,status='fit',turn=turn,wet_index=order[0],
                                        vent=label,runs=runs,metrics=metrics)
    return dict(**result,status='no layout in expanded search')

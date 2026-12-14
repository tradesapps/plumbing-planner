"""Single-bay crossover search. Free wall penetrations, fixed main and board."""
from collections import Counter
from itertools import product
from math import asin, atan2, cos, degrees, dist, radians, sqrt

from rolled import G, N, main, lead
from verify import distance
from roll_check import unit, angle
from offsets import OD, approach, inspect_offset, FACE, SWEEP
from blocking import clearance

# Part 601 ABS branch plus part 321 return. Run legs are upstream, downstream.
LEAD = {1.5: 4.28125 + FACE[45][1.5], 2: 4.65625 + FACE[45][2]}
RUN = {1.5: (4.1875, .5), 2: (5, .8125)}
BOARD = 96


def intersection(a, b, c, d):
    """Interior plan crossing between diagonals. Return both heights."""
    def area(u, v):
        return u[0]*v[1] - u[1]*v[0]

    def vec(p, q):
        return tuple(y-x for x, y in zip(p, q))

    u, v, w = vec(a, b), vec(c, d), vec(a, c)
    if abs(area(u, v)) < 1e-8:
        return None
    s, t = area(w, v)/area(u, v), area(w, u)/area(u, v)
    if 1e-7 < s < 1-1e-7 and 1e-7 < t < 1-1e-7:
        return (a[0]+s*u[0], a[1]+s*u[1], a[2]+s*u[2], c[2]+t*v[2])


def rise_budget(job, upper_size, extra, stub):
    """Necessary clearance only. Applies to uniformly padded, graded routes.

    At y the upper center needs depth >= r_upper + G*y. The lower
    center can be no deeper than -main(y). Its rolled wye costs another
    length*N*sin(roll)/sqrt(2) relative to the extrapolated main. Ignore
    extra diagonal fall and use the shortest lead for an optimistic bound.
    """
    room = -main(job, 0)[2] - (OD[2]/2 + OD[upper_size] + 3*extra)
    fraction = sqrt(2)*room / ((LEAD[2]+stub)*N)
    return dict(room=room, max_roll=degrees(asin(min(fraction, 1))) if room >= 0 else None)


def main_check(job, upper_size, ties, stub, extra):
    x, y, _ = job['floor']
    ex, end, z = job['outlet']
    first, second = ties
    if x != ex or not y < first < second < end:
        return 'main layout'
    if min(x-job['bay'][0], job['bay'][1]-x) < .75+OD[3]/2+extra:
        return 'main hits joist'
    if main(job, y)[2]+OD[3]/2+extra > 0 or z-OD[3]/2-extra < -9.25:
        return 'main depth'
    if ((first-y)*N < SWEEP[3]+RUN[upper_size][0]+stub or
            (second-first)*N < RUN[upper_size][1]+RUN[2][0]+stub or
            (end-second)*N < RUN[2][1]+stub):
        return 'run spacing'
    if clearance(end, z, BOARD) < .25:
        return 'blocking'


def lane_check(job, ps, size, extra):
    """Check the approach up to the return. The last lead joins the main."""
    x, y, _ = job['floor']
    left, right = job['bay']
    r = OD[size]/2+extra
    if any(not left+.75+r <= p[0] <= right-.75-r for p in ps[:-1]):
        return 'joist'
    if any(not -9.25+r <= p[2] <= -r for p in ps[:-1]):
        return 'depth'
    rel = ps[0][0]-job.get('stud_origin', 0)
    if abs(rel-round(rel/job['stud'])*job['stud']) < .75+r:
        return 'stud'
    hosts = [((x, y, 0), main(job, y)), (main(job, y), job['outlet'])]
    if any(distance(p, q, a, b) < r+OD[3]/2+extra
           for p, q in zip(ps[:-2], ps[1:]) for a, b in hosts):
        return 'main interference'


def lanes(job, size, tie, rolls, extra, stub, side, direction, bends, starts, *, straight=False):
    left, right = job['bay']
    r = OD[size]/2+extra
    for roll, i in product(rolls, range(10, 39)):
        # Choose transverse distance first, then compute seated center spacing.
        length = i/4*sqrt(2)/cos(radians(roll))
        if length < LEAD[size]+stub:
            continue
        end = lead(job, tie, side, roll, length)
        if end[2]+end[1]*G+r > 0 or not left+.75+r <= end[0] <= right-.75-r:
            continue
        entry = degrees(asin(unit(main(job, tie), end)[2]))
        if entry+1e-9 < degrees(asin(G/N)):
            continue
        if straight and direction==1:
            path=[(end[0],0,end[2]+end[1]*G),end,main(job,tie)]
            if (dist(*path[:2])>=SWEEP[size]+FACE[45][size]+stub
                    and not lane_check(job,path,size,extra)):
                yield dict(size=size, bend=None, paired=False, roll=roll,
                           entry=entry, path=path, lead=length)
        for k in range(int(left*2), int(right*2)+1):
            x0 = k/2
            if (end[0]-x0)*direction*side <= 0:
                continue
            for bend, start in product(bends, starts):
                ps = approach(size, end, x0, bend, start, stub=stub)
                if not ps:
                    continue
                path = ps+[main(job, tie)]
                if not lane_check(job, path, size, extra):
                    yield dict(size=size, bend=bend, paired=bool(start), roll=roll,
                               entry=entry, path=path, lead=length)


def cross_check(job, lower, upper, extra, stub):
    """Replay both paths from their coordinates, including vertical drops."""
    a, b = lower['path'], upper['path']
    if lower['size'] != 2 or upper['size'] not in RUN:
        return 'size', {}
    ties = (b[-1][1], a[-1][1])
    reason = main_check(job, upper['size'], ties, stub, extra)
    if reason:
        return reason, {}
    hit = intersection(a[-4], a[-3], b[-4], b[-3])
    if not hit or hit[2] >= hit[3]:
        return 'no overpass', {}
    separation = (OD[lower['size']]+OD[upper['size']])/2+2*extra
    if hit[3]-hit[2] < separation:
        return 'interference', {}
    for row in (lower, upper):
        ps, size = row['path'], row['size']
        if dist(ps[-1], main(job, ps[-1][1])) > 1e-7:
            return 'disconnected', {}
        if not inspect_offset(ps[:-1], size, row['bend'], stub):
            return 'spacing', {}
        if dist(*ps[-2:]) < LEAD[size]+stub-1e-7:
            return 'lead', {}
        u = unit(ps[-1], ps[-2])
        if u[2] < G/N-1e-9:
            return 'grade', {}
        if abs(angle(u, unit(job['outlet'], main(job, 0)))-45) > 1e-6:
            return 'wye angle', {}
        if abs(angle(unit(*ps[-3:-1]), unit(*ps[-2:]))-45) > 1e-6:
            return 'return angle', {}
        roll = degrees(atan2((G*u[1]+u[2])/N, abs(u[0])))
        if abs(roll-row['roll']) > 1e-6 or abs(degrees(asin(u[2]))-row['entry']) > 1e-6:
            return 'rotation', {}
        reason = lane_check(job, ps, size, extra)
        if reason:
            return reason, {}
    pa = [(a[0][0], 0, 24)]+a
    pb = [(b[0][0], 0, 24)]+b
    gap = min(distance(p, q, u, v) for p, q in zip(pa, pa[1:]) for u, v in zip(pb, pb[1:]))
    gap -= separation
    if gap < 0:
        return 'interference', {}
    floor_gap = min(-row['path'][0][2]-OD[row['size']]/2-extra for row in (lower, upper))
    return 'pass', dict(crossing=hit, pipe_gap=gap, top_gap=floor_gap)


def search(job, lower_rolls, upper_rolls, extra=0, stub=0, upper_size=1.5,
           *, starts=(0, 5), side=-1, bends=(22.5, 45), ties=(26, 46)):
    """Test one tie order and crossing direction. All roll angles are axial."""
    if extra < 0 or stub < 0 or side not in (-1, 1):
        raise ValueError('Invalid envelope, stub or side')
    if any(not 0 <= r < 90 for r in (*lower_rolls, *upper_rolls)):
        raise ValueError('Roll must be in [0, 90)')
    budget = rise_budget(job, upper_size, extra, stub)
    result = dict(board=clearance(*job['outlet'][1:], BOARD), budget=budget,
                  ties=ties, starts=starts, bends=bends, stub=stub, best=None)
    reason = main_check(job, upper_size, ties, stub, extra)
    if reason:
        return dict(result, blocked=reason)
    rolls = [r for r in lower_rolls if budget['max_roll'] is not None and r <= budget['max_roll']+1e-8]
    if not rolls:
        return dict(result, blocked='vertical budget')
    lo = list(lanes(job, 2, ties[1], rolls, extra, stub, side, 1, bends, starts))
    hi = list(lanes(job, upper_size, ties[0], upper_rolls, extra, stub, side, -1, bends, starts))
    counts = Counter()
    best = None
    for a, b in product(lo, hi):
        # Exchange sides between the wall and the two parallel runs.
        if (a['path'][0][0]-b['path'][0][0])*(a['path'][-2][0]-b['path'][-2][0]) >= 0:
            continue
        hit = intersection(*a['path'][-4:-2], *b['path'][-4:-2])
        if not hit:
            continue
        bound = min(-b['path'][0][2]-OD[upper_size]/2-extra,
                    hit[3]-hit[2]-(OD[2]+OD[upper_size])/2-2*extra)
        if bound < 0 or (best and bound <= best['score']):
            counts['bounded'] += 1
            continue
        why, m = cross_check(job, a, b, extra, stub)
        counts[why] += 1
        if why == 'pass':
            score = min(m['pipe_gap'], m['top_gap'])
            if best is None or score > best['score']:
                best = dict(score=score, lower=a, upper=b, **m)
    return dict(result, lanes=[len(lo), len(hi)], counts=counts, best=best)

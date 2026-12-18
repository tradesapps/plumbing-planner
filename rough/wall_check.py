"""Replay a serialized wall and floor network. No calls to the route generators."""
from collections import defaultdict, deque
from itertools import combinations
from math import asin, atan2, ceil, degrees, dist, floor, hypot, isfinite

from blocking import clearance
from offsets import FACE, OD, SWEEP
from roll_check import angle, unit
from verify import distance

EPS = 1e-6


def bore_schedule(job, runs):
    """Straight wall passages. Apply the project's diameter screen to the barrel."""
    origin, pitch = job.get('stud_origin', 0), job['stud']
    for name, size, path in runs:
        for a, b in zip(path, path[1:]):
            if a[1] or b[1] or a[0] == b[0]:
                continue
            lo, hi = sorted((a[0], b[0]))
            for i in range(ceil((lo-origin)/pitch), floor((hi-origin)/pitch)+1):
                x = origin + i*pitch
                z = a[2]+(x-a[0])*(b[2]-a[2])/(b[0]-a[0])
                diameter = OD[size]*dist(a, b)/(hi-lo)+.125
                yield dict(run=name, x=x, z=z, bore=diameter,
                           limit=.60*job['stud_depth'], excess=diameter-.60*job['stud_depth'])


def angle_checks(ps, size, stub):
    """Recover host rotation and actual entry from the last two centerlines."""
    if len(ps) < 3 or ps[0][1] or ps[-3][0] != ps[-2][0]:
        return 'approach', {}
    u = unit(ps[-1], ps[-2])
    normal = hypot(48, 1)
    if abs(angle(u, (0, -48/normal, 1/normal))-45) > EPS:
        return 'wye', {}
    if abs(angle(unit(*ps[-3:-1]), unit(*ps[-2:]))-45) > EPS:
        return 'return', {}
    length = dist(*ps[-2:])
    # ABS 601 + return. A seated 323 has no intervening cut pipe.
    street = size == 2 and abs(length-5.9375) < EPS
    if not street and length < {2:6.15625, 1.5:5.40625}[size]+stub-EPS:
        return 'short wye lead', {}
    faces = [SWEEP[size]]
    for a, b, c in zip(ps, ps[1:], ps[2:-1]):
        turn = angle(unit(a,b), unit(b,c))
        face = next((faces[size] for deg, faces in FACE.items() if abs(turn-deg)<EPS), None)
        if face is None:
            return 'bend', {}
        faces.append(face)
    faces.append(1.46875 if street else FACE[45][size])
    for a, b, one, two in zip(ps, ps[1:], faces, faces[1:]):
        if b[1] <= a[1] or abs(48*(a[2]-b[2])-dist(a[:2], b[:2])) > EPS:
            return 'grade', {}
        if dist(a,b) < one+two+stub-EPS:
            return 'short approach', {}
    return 'pass', dict(roll=degrees(atan2((u[1]+48*u[2])/normal, abs(u[0]))),
                        entry=degrees(asin(u[2])), lead=length, street=street)


def trace(edges, start, target):
    """Return the run IDs along a directed path for inspection by a caller."""
    seen, todo = {start}, deque([(start, [])])
    while todo:
        p, route = todo.popleft()
        if p == target:
            return route
        for q, name in edges.get(p, ()):
            if q not in seen:
                seen.add(q)
                steps = route if route and route[-1] == name else route + [name]
                todo.append((q, steps))
    return None


def audit_wall(job, runs):
    """Require explicit junctions. Air may reverse a drain only on a declared wet leg."""
    runs = [(n, s, list(map(tuple, path))) for n, s, path in runs]
    paths = {n:p for n,s,p in runs}
    sizes = {n:s for n,s,p in runs}
    shared = 'dry' in paths
    expected = {'wc', 'main', 'arm0', 'arm1', 'drop0', 'feed0', 'air0',
                'air1', 'external', 'header', 'stack'}
    expected |= {'dry', 'return'} if shared else {'feed1', 'drop1'}
    if set(paths) != expected or len(runs) != len(paths):
        return 'missing or duplicate run', {}
    if any(len(p)!=3 or not all(map(isfinite,p)) for _,_,ps in runs for p in ps):
        return 'coordinate', {}
    for n,size in sizes.items():
        if n.startswith('arm'):
            if OD.get(size)!=job['wall'][int(n[-1])][2]:
                return 'pipe size', {}
        elif n in ('dry','return','air0','air1','external'):
            if size!=1.5:
                return 'pipe size', {}
        elif size!=(3 if n in ('main','wc') else 2):
            return 'pipe size', {}
    if any(len(ps)<2 or any(dist(a,b)<EPS for a,b in zip(ps,ps[1:])) for _,_,ps in runs):
        return 'degenerate', {}
    x, y, _ = job['floor']
    end = tuple(job['outlet'])
    main = paths['main']
    if (len(main)!=4 or main[-1]!=end or paths['wc']!=[(x,y,0),main[0]]
            or main[0][:2]!=(x,y) or sizes['main']!=3 or sizes['wc']!=3
            or any(p[0]!=x or abs(p[2]-end[2]-(end[1]-p[1])/48)>EPS for p in main)
            or any(b[1]<=a[1] for a,b in zip(main,main[1:]))):
        return 'main', {}
    if (paths['external'][0]!=(job['external'],0,0) or
            paths['stack'][-1]!=(job['stack'],0,96)):
        return 'vent boundary', {}
    for i, (sx, sz, od) in enumerate(job['wall']):
        relative=sx-job['stud_origin']
        if abs(relative-round(relative/job['stud'])*job['stud'])<.75+od/2:
            return 'stud', {}
        arm = paths[f'arm{i}']
        if arm[0]!=(sx,0,sz) or OD[sizes[f'arm{i}']]!=od or paths[f'air{i}'][0]!=arm[1]:
            return 'wall port', {}
        drop = paths['drop0' if shared else f'drop{i}']
        if (not shared and len(drop)!=2) or arm[-1] not in drop[:-1] or drop[-1]!=paths['feed0' if shared else f'feed{i}'][0]:
            return 'drop', {}
        if any(a[:2]!=b[:2] for a,b in zip(drop,drop[1:])):
            return 'drop', {}
        if arm[-1]==drop[-2]:
            lower_face=3.59375 if od==OD[2] else 1.9375
            if dist(*drop[-2:]) < lower_face+SWEEP[2]+job['stub']-EPS:
                return 'drop spacing', {}
    if shared:
        d = paths['drop0']
        if (len(d)!=3 or paths['return'][0]!=paths['dry'][0] or
                {paths['arm0'][-1],paths['arm1'][-1]}!=set(d[:-1])):
            return 'shared ports', {}
        # One symmetric 400 and one 401 reducing tee, in either order.
        lower = next(i for i in (0,1) if paths[f'arm{i}'][-1]==d[1])
        need = 3.59375 + (1.9375 if sizes[f'arm{lower}']==2 else 2.1875) + job['stub']
        if d[0][2]-d[1][2] < need-EPS:
            return 'tee spacing', {}
        if len(paths[f'arm{lower}'])!=3:
            return 'lower vent', {}
    feed_names = ['feed0','dry' if shared else 'feed1']
    if {paths[n][-1] for n in feed_names}!=set(main[1:3]):
        return 'ties', {}
    first = next(n for n in feed_names if paths[n][-1]==main[1])
    if shared and first!='dry' or not shared and not job['eligible'][int(first[-1])]:
        return 'ineligible vent path', {}
    if (dist(*paths['wc'])<SWEEP[3]-EPS or
            dist(*main[:2]) < 4+(4.1875 if shared else 5)+job['stub'] or
            dist(*main[1:3]) < (5.5 if shared else 5.8125)+job['stub'] or
            dist(*main[-2:]) < .8125+job['stub']):
        return 'main spacing', {}
    board = clearance(end[1], end[2], job['board'])
    if board < .25:
        return 'blocking', {}
    entries, flags = {}, []
    for n in feed_names:
        why, data = angle_checks(paths[n], sizes[n], job['stub'])
        if why!='pass':
            return why, {}
        entries[n] = data
        threshold = job['vent_entry'] if n=='dry' else job['drain_entry']
        if data['entry'] < threshold-EPS:
            flags.append(n+' entry')
    supply, air = defaultdict(list), defaultdict(list)
    segments = []
    pad = job['pad']
    gap = top = 1000
    closest = None
    for n, size, ps in runs:
        r = OD[size]/2+pad
        wall = n not in ('wc','main','feed0','feed1','dry')
        if wall and any(y!=0 for _,y,_ in ps):
            return 'wall plane', {}
        for a,b in zip(ps,ps[1:]):
            if wall:
                if a[0]!=b[0] and abs(a[2]-b[2]) > abs(a[0]-b[0])/48+EPS:
                    return 'wall angle', {}
                if a[0]==b[0]:
                    rel = a[0]-job.get('stud_origin',0)
                    if abs(rel-round(rel/job['stud'])*job['stud']) < .75+r-EPS:
                        return 'stud', {}
                if (n in ('return','external','stack','header') or n.startswith('air')) and a[0]!=b[0] and min(a[2],b[2])<job['vent_level']:
                    flags.append('low vent offset')
                if n=='return' and dist(a,b)<2*SWEEP[size]+job['stub']-EPS:
                    return 'return spacing', {}
                if n=='header' and dist(a,b)<3-EPS:
                    return 'header spacing', {}
                if n.startswith('arm') and dist(a,b)<3+job['stub']-EPS:
                    return 'arm spacing', {}
            for p in (a,b):
                if p[2]<0:
                    if min(p[0]-job['bay'][0],job['bay'][1]-p[0])<r+.75-EPS:
                        return 'joist', {}
                    if p[2]-r < -9.25 or p[2]+r > EPS:
                        return 'depth', {}
                    top=min(top,-p[2]-r)
            if n.startswith(('arm','drop','feed')) or n in ('wc','main','dry'):
                if a[2]-b[2]+EPS < dist(a[:2],b[:2])/48:
                    return 'grade', {}
                if n!='dry':
                    supply[a].append((b,n))
            if n=='dry' or not shared and n in (first,first.replace('feed','drop')):
                air[b].append((a,n))
            elif n.startswith('air') or n in ('external','return','stack'):
                if b[2]-a[2]+EPS < dist(a[:2],b[:2])/48:
                    return 'vent grade', {}
                air[a].append((b,n))
            elif n=='header':
                if abs(b[2]-a[2])+EPS < dist(a[:2],b[:2])/48:
                    return 'header grade', {}
                low, high = sorted((a,b), key=lambda p:p[2])
                air[low].append((high,n))
            segments.append((n,a,b,r))
    air[main[0]].append((main[1],'main'))
    stack = paths['stack'][-1]
    drains = {n:trace(supply,paths[n][0],end) for n in ('wc','arm0','arm1')}
    if None in drains.values():
        return 'drain disconnected', {}
    taps = dict(wc=main[0], arm0=paths['arm0'][1], arm1=paths['arm1'][1],
                external=paths['external'][0])
    vents = {n:trace(air,p,stack) for n,p in taps.items()}
    if None in vents.values():
        return 'vent disconnected', {}
    for (n,a,b,r),(m,c,d,s) in combinations(segments,2):
        if a in (c,d) or b in (c,d):
            common = a if a in (c,d) else b
            p,q = (b if a==common else a),(d if c==common else c)
            if angle(unit(common,p),unit(common,q)) < EPS:
                return 'overlapping incident pipes', {}
            continue
        if any(max(i,j)+r+s+gap<min(k,l) or max(k,l)+r+s+gap<min(i,j)
               for i,j,k,l in zip(a,b,c,d)):
            continue
        room=distance(a,b,c,d)-r-s
        if room < -EPS:
            return 'collision', {'pair':[n,m]}
        if room<gap:
            gap,closest=room,[n,m]
    holes = list(bore_schedule(job,runs))
    if any(h['excess']>EPS for h in holes):
        flags.append('stud bore')
    warnings = []
    if gap < .25:
        warnings.append('pipe clearance below 0.25 in')
    if top < .25:
        warnings.append('pipe-to-floor clearance below 0.25 in')
    return 'connected', dict(strict_status='rejected' if flags else 'screened only',
                             entries=entries, board=board, top=top, gap=gap,
                             closest=closest, bores=holes, conflicts=flags,
                             warnings=warnings,
                             taps=taps, terminal=stack, drains=drains, vents=vents)

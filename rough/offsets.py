"""Exact graded offsets. Inches, outside dimensions and center-to-face takeoffs."""
from math import cos, radians, sqrt, dist
from rolled import G, N
from roll_check import angle, unit

# Charlotte ABS parts 304, 321 and 324 from src/data/fittings.ts
OD = {1.5:1.9, 2:2.375, 3:3.5}
SWEEP = {1.5:2.75, 2:3.25, 3:4}
FACE = {22.5:{1.5:.5, 2:.5, 3:.8125}, 45:{1.5:1.125, 2:1.5, 3:1.75}}

def dimensions(size, bend, dx, *, rotated=False, stub=0):
    """Two matching bends or a turned closet/long sweep and one bend.
    The diagonal and both parallel lines fall at 1/48 in plan. Returns
    None if the projected offset is shorter than the two facing legs.
    """
    if stub < 0 or dx==0:
        raise ValueError('Need nonzero offset and nonnegative face gap')
    face=FACE[bend][size]
    required=face+(SWEEP[size] if rotated else face)+stub
    cosine=cos(radians(bend))*N*N-G*G
    sine=sqrt(1-cosine**2)
    run=abs(dx)/sine
    if run*N < required-1e-9:
        return None
    return dict(travel=run*N,forward=run*cosine,fall=run*G,
                spare=run*N-required,minimum=required*sine/N)

def approach(size, end, drop_x, bend, start, *, stub=0):
    """Return the upstream path from the wall to a parallel lane ending at end.
    start=0 rotates the long sweep. Positive start inserts a matching pair.
    """
    x,y,z=end
    delta=x-drop_x
    leg=dimensions(size,bend,delta,rotated=start==0,stub=stub)
    if not leg:
        return None
    face=FACE[bend][size]
    if start and start*N < SWEEP[size]+face+stub:
        return None
    finish=start+leg['forward']
    if (y-finish)*N < face+FACE[45][size]+stub:
        return None
    p=(x,finish,z+(y-finish)*G)
    q=(drop_x,start,p[2]+leg['fall'])
    return ([(drop_x,0,q[2]+G*start)] if start else [])+[q,p,end]

def inspect_offset(ps,size,bend,stub=0):
    """Recover sizes and angles from emitted coordinates, excluding the wye."""
    if len(ps) not in (3,4) or ps[0][1]!=0 or ps[-2][0]!=ps[-1][0]:
        return False
    if len(ps)==4 and ps[0][0]!=ps[1][0]:
        return False
    f=FACE[bend][size]
    legs=[SWEEP[size]]+[f]*(len(ps)-2)+[FACE[45][size]]
    for a,b,u,v in zip(ps,ps[1:],legs,legs[1:]):
        if b[1]<=a[1] or dist(a,b)<u+v+stub-1e-7:
            return False
        if abs((a[2]-b[2])*48-dist(a[:2],b[:2]))>1e-6:
            return False
    return all(abs(angle(unit(a,b),unit(b,c))-bend)<1e-6
               for a,b,c in zip(ps,ps[1:],ps[2:]))


def downstream_offset(job, new_x, bend, station, last_tie, run_down, stub, extra):
    """Alternate lateral outlet, preserving depth, upstream X and fixed board.

    Return the equivalent straight-main job up to the offset and actual tail.
    Keep all fittings between the last wye and the near edge of the board.
    """
    from rolled import main
    x, y, z = job['outlet']
    leg = dimensions(3, bend, new_x-x, stub=stub)
    if not leg:
        return 'offset too short', None
    face = FACE[bend][3]
    finish = station + leg['forward']
    if ((station-last_tie)*N < run_down+face+stub or
            (min(96-1.75, y)-finish)*N < face+stub):
        return 'offset spacing', None
    left, right = job['bay']
    if min(new_x-left, right-new_x) < .75+OD[3]/2+extra:
        return 'offset hits joist', None
    loss = leg['fall'] - leg['forward']*G
    equivalent = dict(job, outlet=(x, y, z+loss))
    tail = [main(equivalent, last_tie), main(equivalent, station),
            (new_x, finish, z+(y-finish)*G), (new_x, y, z)]
    if any(abs(angle(unit(a,b),unit(b,c))-bend) > 1e-6
           for a,b,c in zip(tail,tail[1:],tail[2:])):
        raise ValueError('Bad offset rotation')
    return equivalent, dict(bend=bend, path=tail, lost_depth=loss, **leg)

"""Reconstruct angles, slopes, ports, and margins from emitted pipe coordinates."""
from math import asin, acos, atan2, degrees, dist
from verify import check, sub, dot
from blocking import clearance

def unit(a,b):
    return tuple(t/dist(a,b) for t in sub(b,a))

def angle(u,v):
    return degrees(acos(max(-1,min(1,dot(u,v)))))

def audit(job,runs,kind,minimum=22.5):
    def get(k):
        return [p for name,d,p in runs if name==k]
    if (len(get('collector'))!=1 or len(get('floor'))!=1 or len(get('arm'))!=2
            or len(get('drop'))!=2 or len(get('riser'))!=2 or not get('external vent')):
        return 'ports',{}
    (main,) = get('collector')
    branches = get('branch')
    info = {}
    if any(a==b for _,_,ps in runs for a,b in zip(ps,ps[1:])):
        return 'degenerate',info
    if len(branches)!=2 or len(main)!=4 or main[-1]!=job['outlet']:
        return 'ports',info
    inlet = get('floor')[0]
    if (inlet[0]!=(*job['floor'][:2],0) or inlet[-1]!=main[0]
            or inlet[1][:2]!=job['floor'][:2] or len(inlet) not in (2,3)):
        return 'floor connection',info
    if len(inlet)==3:
        turn = angle(unit(*inlet[1:]),unit(*main[:2]))
        target = job['floor_turn']
        if target not in (22.5,45) or abs(turn-target)>1e-6 or inlet[1][1]>=main[0][1]:
            return 'floor angle',info
        # 3 inch long sweep + elbow center-to-face dimensions.
        if dist(*inlet[1:])<4+{22.5:.8125,45:1.75}[target]:
            return 'floor takeoff',info
    if sorted(b[-1] for b in branches)!=main[1:3]:
        return 'ties',info
    for i,(sx,sz,_) in enumerate(job['wall']):
        tap=get('arm')[i][-1]
        if (get('arm')[i][0]!=(sx,0,sz) or get('drop')[i]!=[tap,branches[i][0]]
                or get('riser')[i][0]!=tap or tap[:2]!=branches[i][0][:2]):
            return 'wall connection',info
    if any(a[0]!=b[0] or a[1]>=b[1] or abs((a[2]-b[2])*48-(b[1]-a[1]))>1e-6
           for a,b in zip(main,main[1:])):
        return 'collector',info
    if main[1][1]-main[0][1]<9 or main[2][1]-main[1][1]<5.8125:
        return 'run takeoff',info
    if branches[job['wet_index']][-1]!=main[1]:
        return 'wet order',info
    host = unit(main[-1],main[0])
    up = (0,host[2],-host[1])
    entry,roll=[],[]
    for b in branches:
        u=unit(b[-1],b[-2])
        entry.append(degrees(asin(u[2])))
        roll.append(degrees(atan2(dot(u,up),abs(u[0]))))
        if abs(angle(host,u)-45)>1e-6:
            return 'wye angle',info
        for a,p,c in zip(b,b[1:],b[2:]):
            if abs(angle(unit(a,p),unit(p,c))-45)>1e-6:
                return 'bend angle',info
        leg=dist(*b[-2:])
        if (kind=='hub' and leg<6.15625-1e-7) or (kind=='street' and abs(leg-5.9375)>1e-7):
            return 'branch takeoff',info
        if dist(*b[:2])<4.75 or any(dist(a,c)<3 for a,c in zip(b[1:-2],b[2:-1])):
            return 'bend spacing',info
    info.update(entry=entry,roll=roll)
    # Test the whole envelope, also when a riser would start above the floor.
    left,right=job['bay']
    radius=job.get('envelope_od',2.875)/2
    if radius<2.375/2:
        raise ValueError('Envelope cannot be smaller than the pipe')
    info['ceiling']=min(-p[2]-radius for b in branches for p in b)
    info['side']=min(min(p[0]-left,right-p[0])-.75-radius for b in branches for p in b)
    relative=[b[0][0]-job.get('stud_origin',0) for b in branches]
    info['stud']=min(abs(x-round(x/job['stud'])*job['stud'])-.75-radius for x in relative)
    info['board']=clearance(main[-1][1],main[-1][2],96)
    if min(entry)<minimum-1e-8:
        return 'entry',info
    for key in ('ceiling','side','stud'):
        if info[key]<0:
            return key,info
    if info['board']<.25:
        return 'blocking',info
    # Expand branch runs to a conservative proxy diameter, including at elbows.
    proxy = dict(floor=4,collector=4,branch=2*radius,drop=2*radius)
    expanded=[(name,proxy.get(name,d),ps) for name,d,ps in runs]
    status,gap=check(job,expanded,left,right,wet_span=(main[0],main[1]))
    if status!='pass':
        return status,info
    info['depth_band']=[-main[-1][2]-info['ceiling'], -main[-1][2]+info['board']-.25]
    info['segment_gap']=gap
    info['margin']=min(gap,info['ceiling'],info['side'],info['stud'],info['board']-.25)
    return 'pass',info

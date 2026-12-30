"""From the lower pin, replay both offsets and the A vent in the fixed bay."""
import json, sys
from math import dist, hypot, sin, cos, pi
from drop_b_check import inspect as lower, pt, along

def inspect(row, variable=None):
    errors=[lower(row)]
    t=row["crossingB"]
    rigid=row.get("pins",{}).get("rigidOffset")
    if rigid is not None:
        assert row["branch"]["held"] and rigid==t["pipes"]
    assert t["number"]==324 and 1.5<=t["extra"]<=2
    a,b=map(pt,t["vent"])
    # Verified stops on A's existing vent, also checked in the lower replay.
    assert row["upper"]["tie"]["stop"]==t["vent"][1]
    errors.append(abs(dist(a,b)-row["upper"]["run"]))
    if variable is None:
        errors.extend([
                   dist(a,(-11.05416574438096,30.771966747929852,1.3273065841911065)),
                   dist(b,(31.171436210212534,31.651851390860205,2.192403515432601))])
    else:
        assert (a,b)==tuple(map(pt,variable))
    assert a[0]<12 and b[0]>26.5
    sy=(b[1]-a[1])/(b[0]-a[0])
    sz=(b[2]-a[2])/(b[0]-a[0])
    # A continuous path between the two height bands intersects the vent
    # in elevation. Even at either edge, constrained X leaves too little Z.
    front,back=[],[]
    for x in [12+19/16,26.5-19/16]:
        z=a[2]+sz*(x-a[0])
        front.append(z+2.375+.95-3.5)
        back.append(2.375+.95-z)
    if variable is None:assert min(front)>1.64895 and min(back)>1.25263
    up=(0,1,0)
    wall=pt(row["wallB"]["wall"])
    assert wall[1:]==(4.6875,1.75) and wall[0] in (23.625,23.625-1/32,23.625-3/64)
    start=along(wall,up,1/8)
    errors.append(dist(along(wall,up,-27/32),pt(t["connector"]["a"])))
    errors.append(dist(along(start,up,27/32),pt(t["connector"]["b"])))
    p=start
    assert len(t["pipes"])==5
    if variable is None:assert 1.57198 < 3.6375 + 2.1375*(hypot(1,sz)-1) - (a[2]+sz*(25-a[0])) < 1.57199
    side=t["side"]
    radius=hypot(side,t["offset"])
    tape=t.get("tape")
    if tape:
        from math import atan2,degrees
        errors.extend([abs(degrees(atan2(side,-t["offset"]))-tape["angle"]),
                       abs(tape["ticks"]/16-t["pipes"][1]["length"]),
                       abs(tape["ticks"]/16-t["pipes"][3]["length"])])
        assert tape["open"] and tape["min"]<=tape["angle"]<=tape["max"]
        if tape["step"]:
            assert tape["angle"]%tape["step"]==0
    top=t.get("top")
    tx=wall[0] if not top else top["x"]
    if top:
        assert not top["installed"] and tx in (23.625,23.625-1/32,23.625-3/64)
        assert row["pins"]["fixedTop"]==t["pipes"][4]
        assert pt(t["pipes"][4]["a"])==(tx,top["bottom"],1.75)
        assert row["proposal"]["request"]["top"]==top
    wall_gaps=[.25]
    stud_gaps=[]
    for i,(tube,sign) in enumerate(zip(t["pipes"],(0,-1,0,1,0))):
        sine=-sin(sign*pi/8)
        if i==3 and top:
            # The fourth corner must lie half an inch below the pinned start.
            # Reconstruct this leg independently from the far vertical.
            dx,dz=tx-p[0],1.75-p[2]
            length=hypot(dx,dz)/sin(pi/8)
            errors.extend([abs(length-1-tube["length"]),abs(p[1]+length*cos(pi/8)+.5-top["bottom"])])
            ray=(dx/length,cos(pi/8),dz/length)
        else:
            ray=(sine*side/radius,cos(sign*pi/8),sine*t["offset"]/radius)
        if i:
            wall_gaps.extend([p[2]+t["extra"]-1.5,3.5-p[2]-1.5])
            stud_gaps.extend([p[0]-13.5,25-p[0]])
            if rigid is None and (not top or i<=2): assert abs(p[1]-a[1]-sy*(wall[0]-a[0]))>=5.999999
            assert min(abs(p[1]-a[1]-sy*(x-a[0])) for x in [12,26.5])>1.25+1.5+.95
            p=along(p,ray,.5)
        errors.append(dist(pt(tube["a"]),p))
        assert tube["length"]>=1.5 and ray[1]*48>=abs(ray[2])
        if i==2:
            # Minimize squared distance over X on A's projected line.
            x=(p[0]+sz*(p[2]-a[2]+a[0]*sz))/(1+sz*sz)
            y=a[1]+sy*(x-a[0])
            z=a[2]+sz*(x-a[0])
            assert 12<x<26.5 and p[1]<y<p[1]+tube["length"]
            gap=hypot(x-p[0],z-p[2])-1.1875-.95
            assert gap>0
            errors.append(abs(p[0]-wall[0]-side))
            if side>0 and not tape and rigid is None:
                # Extremal X and inset Z produce equal reserve.
                errors.extend([abs(gap-(25-p[0])),abs(gap-(p[2]+t["extra"]-1.5))])
            errors.extend([abs(gap-t["clearance"]),abs(p[2]-wall[2]-t["offset"])])
        p=along(p,ray,tube["length"])
        errors.append(dist(pt(tube["b"]),p))
        if i<4:
            p=along(p,ray,.5)
    errors.extend([abs(t["wall"]-min(wall_gaps)),dist(p,pt(t["upper"])),dist(p,(tx,54.75,1.75))])
    errors.append(abs(t["studGap"]-min(stud_gaps)))
    assert min(stud_gaps)>0 and min(wall_gaps)>0 and max(errors)<1e-8
    return max(errors)

if __name__=="__main__":
    cases=json.load(open(sys.argv[1]) if len(sys.argv)>1 else sys.stdin)
    if isinstance(cases,dict):cases=[cases]
    print(len(cases),"crossings, maximum residual",max(map(inspect,cases)))

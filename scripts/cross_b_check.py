"""From the lower pin, replay both offsets and the A vent in the fixed bay."""
import json, sys
from math import dist, hypot, sin, cos, pi
from drop_b_check import inspect as lower, pt, along

def inspect(row):
    errors=[lower(row)]
    t=row["crossingB"]
    assert t["number"]==324 and t["extra"]==2
    a,b=map(pt,t["vent"])
    # Verified stops on A's existing vent, also checked in the lower replay.
    assert row["upper"]["tie"]["stop"]==t["vent"][1]
    errors.extend([abs(dist(a,b)-row["upper"]["run"]),
                   dist(a,(-11.05416574438096,30.771966747929852,1.3273065841911065)),
                   dist(b,(31.171436210212534,31.651851390860205,2.192403515432601))])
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
    assert min(front)>1.64895 and min(back)>1.25263
    up=(0,1,0)
    wall=pt(row["wallB"]["wall"])
    assert wall==(23.625-3/64,4.6875,1.75)
    start=along(wall,up,1/8)
    errors.append(dist(along(wall,up,-27/32),pt(t["connector"]["a"])))
    errors.append(dist(along(start,up,27/32),pt(t["connector"]["b"])))
    p=start
    assert len(t["pipes"])==5
    wall_gaps=[.25]
    for i,(tube,sign) in enumerate(zip(t["pipes"],(0,-1,0,1,0))):
        ray=(0,cos(sign*pi/8),sin(sign*pi/8))
        if i:
            wall_gaps.extend([p[2]+2-1.5,3.5-p[2]-1.5])
            assert abs(p[1]-a[1]-sy*(p[0]-a[0]))>=5.99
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
            errors.extend([abs(gap-t["clearance"]),abs(p[2]-wall[2]-t["offset"])])
        p=along(p,ray,tube["length"])
        errors.append(dist(pt(tube["b"]),p))
        if i<4:
            p=along(p,ray,.5)
    errors.extend([abs(t["wall"]-min(wall_gaps)),dist(p,pt(t["upper"])),dist(p,(wall[0],54.75,wall[2]))])
    assert min(wall_gaps)>0 and max(errors)<1e-8
    return max(errors)

if __name__=="__main__":
    cases=json.load(open(sys.argv[1]) if len(sys.argv)>1 else sys.stdin)
    if isinstance(cases,dict):cases=[cases]
    print(len(cases),"crossings, maximum residual",max(map(inspect,cases)))

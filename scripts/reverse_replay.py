"""Build the two 304 turns and upright takeoff by independent angle search."""
import sys
import json
from math import dist, hypot, cos, sin, atan, pi, sqrt
from bay_return_controls import along, dot


def pt(p):
    return tuple(p[k] for k in "xyz")


def root(func,lo,hi):
    assert func(lo)*func(hi)<=0
    for _ in range(65):
        m=(lo+hi)/2
        if func(m)*func(lo)>0:
            lo=m
        else:
            hi=m
    return (lo+hi)/2


def replay(row,reserve=0,continuation=None):
    a,r,u=row["settings"],row["r"],row["low"]
    p,m=r["section"],r["main"]
    drop,arm,tail,bridge,feed,diag,front,back,stub=row["cuts"]
    assert min(bridge,arm,tail,feed,diag,front,back)>=1.5-1e-8
    assert drop>=a["deck"]+.75+reserve and not a["header"]
    assert p["grade"]==a["pitch"]==.25 and m["sign"]==1
    if a["source"]=="print":
        hub,A,B,C,J=.6875,6.59375,4.75,4.65625,.8125
    else:
        hub,A,B,C,J=.69,6.81,4.88,4.63,.88
    x=p["extent"]["shower"]
    hand=1 if m["x"]>x else -1
    slope=atan(1/48)
    c,s=cos(slope),sin(slope)
    def direction(t):
        return (hand*c*sin(t),-s,c*cos(t))
    forward=direction(0)
    cross=direction(root(lambda t: dot(direction(t),forward),1.5,1.6))
    yaw=root(lambda t: dot(direction(t),cross),3,3.3)
    axis=direction(yaw)
    into=(-hand*s*sin(yaw),-c,-s*cos(yaw))
    away=(hand*cos(yaw),0,-sin(yaw))
    def middle(roll):
        return tuple(-a["side"]*sin(pi/8)*cos(roll)*v-cos(pi/8)*w+sin(pi/8)*sin(roll)*z
                     for v,w,z in zip(away,(0,1,0),(hand*sin(yaw),0,cos(yaw))))
    mid=middle(root(lambda t: dot(middle(t),into)-cos(pi/8),-.5,.5))
    mode=row.get("inletMode","pair")
    first=(x,a["deck"]-drop-hub,r["fixtureZ"])
    second=along(first,mid,hub+1.5)
    trap=along(second,into,-1)
    if mode!="pair":
        assert mode in ("pitched","inclined")
        port=(0,-1,0) if mode=="pitched" else into
        assert drop>.75
        first=second=along((x,a["deck"],r["fixtureZ"]),port,drop)
        trap=along(first,port,-2.5)
        lip=-first[1]+port[1]*.75-1.5*hypot(port[0],port[2])
        assert lip>=0 and abs(lip-row["lip"])<1e-8
        # Deck hole centered at the shower top. Check the farthest
        # point of the oblique section at the lower face of the deck.
        for name,diameter in [("physicalHole",2.375),("targetHole",2.5)]:
            rad=diameter/2 / (-port[1])
            shift=a["deck"]*hypot(port[0],port[2])/(-port[1])
            assert abs(2*(rad+shift)-row[name])<1e-8
        assert a["hole"]>=row["physicalHole"]
        assert abs(dot(port,axis)-(s if mode=="pitched" else 0))<1e-10
    shoulder=along(trap,axis,A)
    assert -shoulder[1]+B*(1 if mode=="pitched" else c)+1.25+a["required"]<=p["joistDepth"]+1e-8
    tap=along(shoulder,axis,arm+1.0625)
    near=along(tap,axis,1.9375+tail+3.25)
    far=along(near,cross,bridge+6.5)
    assert row["behind"]>=1.5-min(near[2],far[2])-1e-8
    turn=along(far,forward,3.25+feed+1.5)
    join=along((m["x"],-m["depth"],m["z"]),forward,front+5-J)
    downstream=along(join,forward,back+J)
    length=dist(join,turn)
    b=[(v-u)/length for u,v in zip(turn,join)]
    err=max(abs(dot(b,forward)-sqrt(.5)),abs(length-diag-C-1.5),
            abs(b[1]+s),abs(join[2]-m["z"]-row["station"]),
            dist(downstream,(m["x"],-m["depth"]-m["length"]/48,m["z"]+m["length"])))
    rot=row["choice"]["roll"]*pi/180
    up=tuple(-cos(rot)*t+sin(rot)*d for t,d in zip(into,away))
    assert up[1]+1e-14>=sqrt(.5) and abs(dot(up,axis))<1e-8
    assert along(tap,up,2.1875+.687)[1]+1.25*hypot(up[0],up[2])+reserve<=1e-8
    end=along(tap,up,2.1875+stub)
    slab=a["deck"]+u["bay"]["plate"]
    center=along(tap,up,(slab*.5-tap[1])/up[1])
    err=max(err,dist(end,pt(row["tip"])),dist(center,pt(row["bore"])),(abs(end[1]-a["deck"]-12) if continuation is None else continuation(row,end,up)),abs(center[2]-u["z"]))
    assert err<1e-8,err
    # Check the imported framing again without the solver's angle-window
    # or tangent triangles. Walk each sweep with a Lipschitz padding
    # equal to half a sample spacing along the centerline.
    assert abs(bridge+6.5-row["choice"]["span"])<1e-8
    assert abs(tail-row["choice"]["tail"])<1e-8
    assert 4<=arm+1.0625 and arm+1.0625+A<=60
    assert a["hole"]>=2.375
    if mode=="pair":
        assert abs(row["lip"]+first[1]+hub+.75)<1e-8
    assert abs(row["behindNeed"]-(1.5-min(near[2],far[2])))<1e-8
    bay=u["bay"]
    gate=[v["x"] for v in p["gates"]]
    gap=p["width"]/2
    assert (gate[0]-x)*hand>0 and (far[0]-gate[0])*hand>0 and (gate[1]-far[0])*hand>0
    for pt0 in [first,second,trap,shoulder,tap,near]:
        assert min((gate[0]-pt0[0])*hand,(pt0[0]-bay["far"])*hand)>=gap+1.5
    assert min(abs(far[0]-x0) for x0 in gate)>=gap+1.5
    assert min(abs(m["x"]-x0) for x0 in gate)>=gap+1.75
    for start,radius in [(far,1.1875),((m["x"],-m["depth"],m["z"]),1.75)]:
        last=along(start,forward,(r["extent"]-start[2])/c)
        assert -last[1]+radius/c<=p["joistDepth"]+1e-8
    assert turn[2]>=r["extent"]+4-1e-8 and join[2]>=r["extent"]+5-J+3.75+.25-1e-8
    def sweep(corner,incoming,outgoing):
        n=96
        bound=1.50+3.25*pi/(4*n)
        for i in range(n):
            t=(i+.5)*pi/(2*n)
            q=along(along(corner,incoming,3.25*(sin(t)-1)),outgoing,3.25*(1-cos(t)))
            assert bound<=-q[1]<=p["joistDepth"]-bound
            for x0 in gate+[bay["far"]]:
                assert hypot(max(0,abs(q[0]-x0)-gap),max(0,-q[2]))>=bound
    sweep(near,axis,cross)
    sweep(far,cross,forward)
    # Both faces and the full stud interval. Project an orthonormal
    # basis for the pipe cross section onto the horizontal planes.
    perpendicular=(axis[1]*up[2]-axis[2]*up[1],axis[2]*up[0]-axis[0]*up[2],axis[0]*up[1]-axis[1]*up[0])
    def at_height(y):
        return along(tap,up,(y-tap[1])/up[1])
    def half(k,radius):
        return radius*hypot(*(e[k]-e[1]*up[k]/up[1] for e in (axis,perpendicular)))
    wall=u["wall"]["face"]
    plate=at_height(slab)
    radius=u["hole"]/2
    for j in [0,slab]:
        cut=at_height(j)
        assert min(cut[2],wall-cut[2])>=half(2,.95)
        if row["entry"]=="angled":
            assert radius>=.95 and min(cut[2],wall-cut[2])>=half(2,radius)+reserve
        else:
            assert row["entry"]=="square"
            assert min(center[2],wall-center[2])>=radius+reserve
            assert hypot(cut[0]-center[0],cut[2]-center[2])+.95/up[1]<=radius
    assert min(end[2],wall-end[2])>=half(2,.95)
    for post in bay["studs"]:
        a0,a1=sorted((plate[0],end[0]))
        assert post<a0-bay["studWidth"]/2-half(0,.95)-reserve or post>a1+bay["studWidth"]/2+half(0,.95)+reserve
        if row["entry"]=="angled":
            assert abs(plate[0]-post)>=bay["studWidth"]/2+half(0,radius)+reserve
        else:
            assert abs(center[0]-post)>=bay["studWidth"]/2+radius+reserve
    return err


if __name__=="__main__":
    rows=json.load(open(sys.argv[1]) if len(sys.argv)>1 else sys.stdin)
    if isinstance(rows,dict):
        rows=[rows]
    print(len(rows),"turns, maximum closure error",max(map(replay,rows)))

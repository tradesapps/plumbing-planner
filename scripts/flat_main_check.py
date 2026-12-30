"""Independent distances in the oblique plane of two 601 axes."""
from math import dist, hypot
from riser_replay import pt

def dot(a,b):return sum(x*y for x,y in zip(a,b,strict=True))

def sub(a,b):
    return tuple(x-y for x,y in zip(a,b))

def orient(a,b,p):
    x,y=sub(b,a)
    u,v=sub(p,a)
    return x*v-y*u

def point(p,a,b):
    v=sub(b,a)
    t=max(0,min(1,dot(sub(p,a),v)/dot(v,v)))
    return dist(p,tuple(x+t*y for x,y in zip(a,v)))

def edges(first,second):
    a,b=first
    c,d=second
    if orient(a,b,c)*orient(a,b,d)<0 and orient(c,d,a)*orient(c,d,b)<0:
        return 0
    return min(point(a,c,d),point(b,c,d),point(c,a,b),point(d,a,b))

def distances(dual,stops=(.88,.88)):
    # Reduce to a plane from reconstructed junctions and B's turn.
    # Each straight barrel projects to a rectangle. Distances to its
    # four edges include the actual flat end planes.
    a,b=dual["a"],dual["b"]
    origin=pt(b["join"])
    end=pt(a["join"])
    span=dist(end,origin)
    u=tuple(v/span for v in sub(end,origin))
    turn=sub(pt(b["turn"]),origin)
    w=sub(turn,[dot(turn,u)*v for v in u])
    lateral=tuple(v/hypot(*w) for v in w)
    def plane(p):
        v=sub(pt(p),origin)
        x,y=dot(v,u),dot(v,lateral)
        assert abs(hypot(x,y)-hypot(*v))<1e-8
        return (x,y)
    def parts(piece,stop):
        j=plane(piece["join"])
        t=plane(piece["turn"])
        rays=[((-250,t[1]),t),(t,j)]
        # Distances in inches from projected pipe stops and hub depths.
        x=j[0]
        r=2.25
        rect=[(x+stop-6.5,-r),(x+stop+1.5,-r),(x+stop+1.5,r),(x+stop-6.5,r)]
        return rays,list(zip(rect,rect[1:]+rect[:1]))
    ra,ca=parts(a,stops[1])
    rb,cb=parts(b,stops[0])
    def gap(one,two):
        return min(edges(i,j) for i in one for j in two)
    margins=[gap(ra,rb)-4.5,gap(ca,rb)-2.25,gap(ra,cb)-2.25,gap(ca,cb)]
    return margins

def verify(dual):
    margins=distances(dual)
    assert min(margins)>=.25-1e-8
    model=dual["flatBarrels"]
    assert model["required"]==.25 and model["radius"]==2.25
    assert abs(min(margins)-.25-model["margin"])<1e-8
    assert abs(dual["margin"]-model["margin"])<1e-8
    return margins

if __name__=="__main__":
    from cross_b_check import inspect
    from collections import Counter
    import json,sys
    counts=Counter()
    worst=0
    for i,line in enumerate(sys.stdin):
        case=json.loads(line)
        b=case["b"]
        assert b==131+i/32
        space=(144-b)*hypot(1,1/48)-2.38
        expected="excluded" if space<8 else "unresolved" if space<8.25 else "found"
        original="excluded" if space<8 else "unresolved" if space<10.37 else "found"
        assert case["state"]==expected and case["old"]==original
        counts["added" if expected!=original else original]+=1
        assert len(case["packets"])==(5 if expected=="found" else 0)
        for packet in case["packets"]:
            assert bool(packet["shared"].get("flatBarrels"))==(expected!=original)
            assert packet["proposal"]["stationB"]==b
            worst=max(worst,inspect(packet))
            counts["replays"]+=1
    assert i==96
    print(dict(counts),"worst residual",worst)

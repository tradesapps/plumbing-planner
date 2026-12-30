"""Reconstruct the pipe perimeter directly at each face in world coordinates."""
from math import cos, sin, hypot, dist, pi
import json
import sys
from riser_replay import replay, extension, pt, dot, along


def diff(a, b):
    return tuple(x-y for x,y in zip(a,b))


def face(p, drift, normal, axis, radius, diameter, x=0, z=0):
    # Horizontal pipe section from an orthogonal basis of the pipe disk.
    cross=(-axis[2],0,axis[0])
    u=tuple(v/hypot(*cross) for v in cross)
    v=(axis[1]*u[2],axis[2]*u[0]-axis[0]*u[2],-axis[1]*u[0])
    center=(p[0]+drift["x"]+x,p[1],p[2]+drift["z"]+z)
    def distance(t):
        a=along(along(p,u,cos(t)*radius),v,sin(t)*radius)
        b=along(a,axis,(p[1]-a[1])/axis[1])
        return dist(b,along(center,normal,dot(diff(b,center),normal)))
    step=pi/24
    samples=[distance(i*step) for i in range(48)]
    best=max(samples)
    if best-min(samples)>1e-12:
        for i,s in enumerate(samples):
            if s<max(samples[i-1],samples[(i+1)%48]):
                continue
            lo,hi=(i-1)*step,(i+1)*step
            for _ in range(45):
                a,b=(2*lo+hi)/3,(lo+2*hi)/3
                if distance(a)>distance(b):
                    hi=b
                else:
                    lo=a
            best=max(best,distance((lo+hi)/2))
    return diameter/2-best


def audit(rec):
    route,m,q=rec["route"],rec["reading"],rec["observed"]
    def check(row,end,up):
        err=extension(row,end,up)
        bay=row["low"]["bay"]
        slab=row["settings"]["deck"]+bay["plate"]
        pts=[along(end,up,(y-end[1])/up[1]) for y in (0,slab)]
        offsets=[m["bottom"],m["top"]]
        bore=[(p[0]+r["x"],p[1],p[2]+r["z"]) for p,r in zip(pts,offsets)]
        for key,actual in zip(("bottom","top"),bore):
            err=max(err,dist(actual,pt(q[key])))
        n=tuple(a/dist(*bore) for a in diff(bore[1],bore[0]))
        d=m["diameter"]
        edge=min(min(p[2],row["low"]["wall"]["face"]-p[2]) for p in bore)-d*.5*hypot(1,n[2]/n[1])
        seat=min(abs(bore[1][0]-s) for s in bay["studs"])-bay["studWidth"]/2-d*.5*hypot(1,n[0]/n[1])
        err=max(err,abs(q["edge"]-edge),abs(q["seat"]-seat),dist(n,pt(q["n"])))
        w=rec["error"]
        for label,radius in [("physical",.95),("reserve",1.0125)]:
            low=1e9
            for p,delta,side in zip(pts,offsets,("under","over")):
                a=face(p,delta,n,up,radius,d)
                err=max(err,abs(a-q[side][label]))
                low=min(low,a)
            assert abs(low-q[label])<1e-9
            def corner(width):
                return min(face(p,r,n,up,radius,d,x,z)
                           for p,r in zip(pts,offsets)
                           for x in (-width,width) for z in (-width,width))
            err=max(err,abs(corner(w)-rec["worst"][label]))
            cap=rec["limits"][label]
            if cap is None:
                assert min(low,edge,seat)<1e-9
            else:
                err=max(err,abs(min(corner(cap),edge-cap,seat-cap)))
        assert err<1e-8,err
        return err
    return replay(route,continuation=check)


if __name__=="__main__":
    rows=json.load(open(sys.argv[1]) if len(sys.argv)>1 else sys.stdin)
    if isinstance(rows,dict):
        rows=[rows]
    from collections import Counter
    print(Counter(x["observed"]["status"] for x in rows))
    print(len(rows),"checks, maximum disagreement",max(map(audit,rows)))

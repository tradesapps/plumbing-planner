"""Rebuild both branches from fixed ends and three consecutive main cuts."""
import json
import sys
from math import sqrt, dist, sin, cos, atan, pi
from collections import Counter
from head_replay import along, dot, root, pt, check

theta = atan(1/48)
s, c = sin(theta), cos(theta)
u = (0, -s, c)
origin = (38, -5.25, 72)
destination = (38, -8.25, 216)
b0 = (24, -4.629156996358521, 48)
def ray(yaw):
    return (c*sin(yaw), -s, c*cos(yaw))
d = ray(root(lambda x: dot(ray(x), u) - sqrt(.5), 0, pi/2))


def inspect(packet):
    dual = packet["shared"]
    mains = dual["main"]
    assert len(mains) == 3 and all(m["length"]>=1.5 for m in mains)
    assert abs(mains[1]["length"] - 3 - dual["exposed"]) < 1e-9
    assert mains[1]["length"] >= 3
    errors = []
    run = origin
    for i, m in enumerate(mains):
        errors.append(dist(run, pt(m["a"])))
        run = along(run, u, m["length"])
        errors.append(dist(run, pt(m["b"])))
        if i==2:
            break
        name="ba"[i]
        piece=dual[name]
        if packet["pins"]["hold"] in (name, "both"):
            assert packet["pins"]["initial"+name.upper()] == piece["diagonal"]
        join = along(run, u, 4.12)
        errors.append(dist(join, pt(piece["join"])))
        diag = piece["diagonal"]
        stop = along(join, d, -4.63)
        errors.append(dist(stop, pt(diag["b"])))
        stop = along(stop,d,-diag["length"])
        errors.append(dist(stop, pt(diag["a"])))
        bend = along(stop, d, -1.5)
        errors.append(dist(bend,pt(piece["turn"])))
        assert bend[2] >= 148-1e-8
        if name=="b":
            feed=piece["feed"]
            assert pt(feed["a"])==b0
            exit=along(b0,u,feed["length"])
            errors.extend([dist(exit,pt(feed["b"])),dist(along(exit,u,1.5),bend)])
            assert -along(b0,u,(144-b0[2])/c)[1]+1.1875/c < 9.25
            assert min(abs(b0[0]-x) for x in (0,16,32)) > 1.1875 + .75
        else:
            errors.append(abs(diag["length"]-packet["showerCuts"]["diagonal"]))
        run=along(join,u,.88)
    errors.append(dist(run, destination))
    # Collapse B only for the single-branch reconstruction from the shower.
    k=packet["showerCuts"]
    lengths=[k[key] for key in ("drop","arm","tail","bridge","feed","diagonal")]
    lengths += [mains[0]["length"]+5+mains[1]["length"],mains[2]["length"],k["vent"]]
    errors.append(check(dict(packet,cuts=lengths)))
    # Independent geometric lower bounds via projected distances
    # of A's diagonal to B's downstream lip and A's lip to B.
    p=pt(dual["a"]["join"])
    q=pt(dual["b"]["join"])
    lip=along(q,u,2.38)
    h=dot([v-w for v,w in zip(lip,p)],d)
    separation = min(dist(lip,along(p,d,h)),dist(q,along(p,u,-5.62)))
    if dual.get("flatBarrels"):
        from flat_main_check import verify
        assert packet["proposal"]["request"]["flat"] is True
        verify(dual)
    else:
        assert separation >= 4.75-1e-9
    assert max(errors) < 1e-8
    return max(errors)


def audit(data):
    result=Counter()
    residual=0
    for case in data:
        a,b=case["a"],case["b"]
        pin=case["pins"]["hold"]
        # Work in developed length. Leave one end socket past the
        # downstream wye. Give B the first whole inch past its screen
        # when B is free (90 is sufficient throughout these trials).
        last=a/c if pin in ("a","both") else 144/c-2.38
        first=b/c if pin in ("b","both") else 90/c
        free=last-first-5
        expected="excluded" if free<3 else "unresolved" if free<5.37 else "found"
        assert expected==case["state"]
        if case["crossing"]:
            point=pt(case["crossing"])
            for start,axis in [(b0,u),(pt(case["pins"]["initialA"]["a"]),d)]:
                k=dot([v-w for v,w in zip(point,start)],axis)
                assert k>.75 and dist(along(start,axis,k),point)<1e-8
            assert point[2] < pt(case["pins"]["initialB"]["a"])[2] - 1.5
        if case["packet"]:
            residual=max(residual,inspect(case["packet"]))
        assert (case["packet"] is not None)==(expected=="found")
        result[expected]+=1
    print(result,"maximum residual",residual)


if __name__=="__main__":
    data=json.load(sys.stdin if len(sys.argv)==1 else open(sys.argv[1]))
    if isinstance(data,list):
        audit(data)
    else:
        print("maximum residual",inspect(data))

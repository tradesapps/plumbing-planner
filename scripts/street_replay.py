"""Replay a six-turn direct-mate export or a batch. Python standard library only."""
from math import cos, sin, radians, dist, hypot, atan
import sys
import json


def check(item):
    data = item["input"]
    assert data["source"] in ("print","table")
    printed = data["source"] == "print"
    # Leg to stop when at a hub. Leg to tip for a spigot.
    a, b, c = (1+1/4, 11/16, 1/2) if printed else (1.31, .69, .69)
    entry = [a, 1.5, 1.5, c, c, c]
    exit_leg = [a, b, b, c, c, c]
    plan = item["plan"]
    cuts = plan["cuts"]
    assert len(cuts) == 7 and len(plan["rolls"]) == 6
    assert cuts[1:3] == [None, None]
    f, right, normal = (0,-1,0), (0,0,1), (-1,0,0)
    p = (36, 3.9375, 0)
    advance = lambda p,u,d: tuple(x+y*d for x,y in zip(p,u))
    def rotate(x,y,d):
        c,s = cos(radians(d)),sin(radians(d))
        return tuple(c*u+s*v for u,v in zip(x,y)),tuple(c*v-s*u for u,v in zip(x,y))
    heights = []
    slopes = []
    for i, angle in enumerate([60]+[22.5]*5):
        if cuts[i] is not None:
            assert cuts[i]>=1.5
            p = advance(p,f,cuts[i])
        if i == 0:
            heights.append(-p[1]-1.5)
        p = advance(p,f,entry[i])
        right, normal = rotate(right,normal,plan["rolls"][i])
        f,right = rotate(f,right,angle)
        slopes.append(-12*f[1]/hypot(f[0],f[2]))
        p = advance(p,f,exit_leg[i])
    assert cuts[6]>=.75
    p = advance(p,f,cuts[6])
    g = atan(1/48)
    err = dist(p,(36.375,-data["depth"],32))
    angular = dist(f,(0,-sin(g),cos(g)))
    assert err < 1e-8 and angular < 1e-9 and min(slopes)>=.25-1e-9
    return dict(error=err,direction=angular,minimumGrade=min(slopes),inletGap=heights[0])


if __name__ == "__main__":
    rows = json.load(open(sys.argv[1]) if len(sys.argv)>1 else sys.stdin)
    if isinstance(rows,dict):
        print(check(rows))
    else:
        results = [check(row) for row in rows]
        for i,r in enumerate(results):
            # These controls leave all other surfaces clear. Only the deck changes the verdict.
            assert (r["inletGap"]>=0) == rows[i]["screened"], (rows[i],r)
        print(len(results), "replays,",sum(r["inletGap"]>=0 for r in results),"clear the first hub")
        print("max errors",max(r["error"] for r in results),max(r["direction"] for r in results))

"""Rebuild a below-rim vent trial from the cut list and both directions."""
import json
from math import cos, dist, hypot, pi, sin, sqrt
import sys
from bay_return_controls import along, dot
from plumb_replay import replay as drain


def replay(row):
    d = row["drain"]
    g = drain(d, geometry=True)
    site = d["site"]
    job = d["settings"]
    assert site["main"]["sign"] == 1
    assert site["section"]["grade"] == .25
    low = row["low"]
    bay = low["bay"]
    wall = low["wall"]
    deck = job["deck"]
    first, second, link, back, stub = row["cuts"]
    assert min(first,second) >= 1.5 - 1e-9 and min(link,back) >= 1.374-1e-9
    assert abs(link-low["cut"]) < 1e-9
    axis = g["axis"]
    rev = tuple(-v for v in axis)
    up = (0,axis[2],-axis[1])
    direction = 1 if bay["far"] > bay["near"] else -1
    # Sweep around the upstream line on a 45° cone until the
    # vent link itself reaches the requested 1:48 pitch.
    def branch(phi):
        return tuple((r+cos(phi)*x+sin(phi)*y)/sqrt(2)
                     for r,x,y in zip(rev,(direction,0,0),up))
    left, right = 0., pi/2
    for _ in range(64):
        angle = (left+right)/2
        if branch(angle)[1] < rev[1]:
            left = angle
        else:
            right = angle
    b = branch(angle)
    assert abs(dot(rev,b)-sqrt(.5)) < 1e-9 and abs(b[1]-rev[1]) < 1e-9
    tap = along(g["feed"],axis,first+4.25-11/32)
    assert dist(tap,along(g["turn"],rev,1.5+second+11/32)) < 1e-8
    assert dist(tap,g["trap"])<=60+1e-8 and dist(tap,g["feed"])>=4
    assert abs(dist(tap,g["feed"])-low["arm"])<1e-8
    turn = along(tap,b,3.375+link+1.125)
    knee = along(turn,rev,1.125+back+1.75)
    tip = along(knee,up,1.75+stub)
    assert abs(tip[1]-deck-12)<1e-9
    err = dist(tip,tuple(row["tip"][k] for k in "xyz"))
    assert err < 1e-8
    assert min(abs(turn[0]-x)-.5*bay["studWidth"] for x in bay["studs"])>=low["hole"]/2
    assert (bay["far"]-turn[0])*direction>=.75+1.25
    assert (tap[0]-bay["near"])*direction>=.75+1.5
    assert (turn[0]-tap[0])*direction>=2.75
    assert (turn[0]-site["section"]["extent"]["shower"])*direction>=2.75
    slab = deck+bay["plate"]
    center = along(knee,up,(slab*.5-knee[1])/up[1])
    assert abs(center[2]-low["z"])<1e-8
    assert min(center[2],wall["face"]-center[2])>=low["hole"]/2
    required = 1.90+(.125 if row["status"]=="exception" else 0)
    assert required/up[1]+slab*up[2]/up[1]<=low["hole"]+1e-8
    assert tip[2]+.95/up[1]<=wall["face"]
    # Reconstruct the high rim of the tilted lip and the low trap
    # centerline vertically beneath the outlet in the trap's frame.
    lip = along(along(knee,up,1.75+.687),rev,1.25)
    deep = along(g["feed"],up,-(4.75 if job["source"]=="print" else 4.88))
    trap = site["section"]["joistDepth"]-job["required"]+deep[1]-1.25
    assert abs(-lip[1]-row["hub"])<1e-8
    assert abs(trap-row["trap"])<1e-8
    assert min(trap,-lip[1])>=row.get("margin",0)-1e-8
    return err


if __name__ == "__main__":
    rows = json.load(open(sys.argv[1]) if len(sys.argv)>1 else sys.stdin)
    if isinstance(rows,dict):
        rows = [rows]
    print(len(rows),"returns, max endpoint error",max(map(replay,rows)))

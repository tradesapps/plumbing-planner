"""Reconstruct a new riser from the drain, two revised cuts and vent cut."""
import json
from math import dist, hypot, pi, sin, cos
import sys
from plumb_replay import replay as check_drain
from bay_return_controls import dot, along


def vec(d):
    return tuple(d[k] for k in "xyz")


def replay(row):
    drain = row["drain"]
    plan = check_drain(drain, geometry=True)
    a, b, cut = row["teeCuts"]
    assert min(a,b) >= 1.5-1e-9
    axis = plan["axis"]
    tap = along(plan["feed"], axis, a+1.0625)
    second = along(plan["turn"], axis, -1.5-b-1.9375)
    assert dist(tap, second) < 1e-8
    assert a+1.0625 >= 4-1e-8 and dist(plan["trap"],tap) <= 60+1e-8
    assert abs(dist(plan["feed"],tap)-row["tap"]["arm"]) < 1e-8
    assert axis[2] > 0
    rise = (0,axis[2],-axis[1])
    assert abs(dot(axis,rise)) < 1e-9
    root = along(tap,rise,2.1875)
    assert along(root,rise,.687)[1]+1.25*rise[2] <= 1e-9
    end = along(root,rise,cut)
    assert dist(end, vec(row["terminal"])) < 1e-8
    deck = drain["settings"]["deck"]
    assert abs(end[1]-deck-12)<1e-8
    h = row["opening"]
    center = vec(h["center"])
    held = row.get("held")
    if held:
        assert dist(vec(held["hole"]),center)<1e-9
        assert h["diameterIn"] == held["diameter"]
        if "pipe" in held:
            assert dist(vec(held["pipe"]["from"]),root) < 1e-8
            assert dist(vec(held["pipe"]["to"]),end) < 1e-8
    # Intersect generators of the outside cylinder independently
    # with the two faces. Sampling is a regression check only.
    gap=1e9
    for i in range(1024):
        p=along(along(root,axis,.95*sin(pi*i/512)),(1,0,0),.95*cos(pi*i/512))
        for y in [0,deck]:
            x,_,z=along(p,rise,(y-p[1])/rise[1])
            gap=min(gap,h["diameterIn"]/2-hypot(x-center[0],z-center[2]))
    assert gap>=-1e-8
    return gap


if __name__=="__main__":
    with open(sys.argv[1]) as f:
        print("sampled radial gap",replay(json.load(f)))

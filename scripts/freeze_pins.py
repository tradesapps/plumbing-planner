"""Synthetic pin coordinates and crossing limits, independent of the TS planner."""
import json
from math import acos, asin, atan, atan2, cos, dist, hypot, sin, sqrt, tan
from random import Random
from head_replay import radial
from vent_between_check import holes, start, lost, pin


def upper(cut):
    x, y, z = start
    d = cut + 2.26
    pitch = atan(1/48)
    bank = acos((1-sin(pitch))/cos(pitch))
    width, back = 36-x, 1.53125-z
    angle = atan2(back, width) + asin((d+5.32)*sin(bank)/sqrt(2)/hypot(width, back))
    u = cos(angle)*cos(pitch), sin(pitch), sin(angle)*cos(pitch)
    middle = (x+d*cos(angle-bank)/sqrt(2), y+1.13+d/sqrt(2), z+d*sin(angle-bank)/sqrt(2))
    seat = [v+1.13*w for v, w in zip(middle, u)]
    end_x = 36-5.32*cos(angle-bank)/sqrt(2)-1.13*u[0]
    end = [v+(end_x-seat[0])*w/u[0] for v, w in zip(seat, u)]
    assert abs(end[2]+1.13*u[2]+5.32*sin(angle-bank)/sqrt(2)-1.53125)<1e-10
    need = 1.5+2.1375/cos(angle)-seat[2]-(25-seat[0])*tan(angle)
    def gap(od):
        return 1.0625-max(radial((a+s,b,c),seat,u,od) for a,b,c in holes for s in (-.75,.75))
    return dict(ends=[seat,end], depth=need, reserve=gap(2.025), wood=gap(1.9))


def exclude(depth, full):
    todo = [(4.375,4.875)]
    boxes = 0
    while todo:
        lo,hi = todo.pop()
        boxes += 1
        if lost(lo,hi,full,pin(depth)):
            continue
        assert hi-lo>1e-10 and boxes<10000, (depth,full)
        mid = (lo+hi)/2
        todo.extend([(lo,mid),(mid,hi)])
    return boxes


def batch():
    rng = Random(5831007)
    pieces = rng.sample(range(4690,4784),20) + rng.sample(range(4640,4680),5)
    rng.shuffle(pieces)
    assert all(upper(i/1024)["wood"]>0 for i in pieces)
    # Positive controls are analytic crossing + stud predictions. A full
    # assembly replay is required to establish the other constraints.
    candidates = {v:upper(v) for v in [4.578857421875,4.49,4.488,4.5,4.625]}
    for i,n in enumerate(pieces):
        cut = n/1024
        a = upper(cut)
        for j,depth in enumerate([a["depth"]-1/2048,a["depth"]+1/2048,
                        rng.uniform(1.57061,1.57103),rng.uniform(1.5681,1.57059),
                        rng.uniform(1.564,1.5678)]):
            inputs = dict(id=f"P{i+1:02}-{j}",cut=cut,drop=(i+2*j)%5,depth=depth)
            held = "clash" if a["depth"]>depth else "pass" if a["reserve"]>=0 else "allowance"
            prediction = dict(held=held,**a)
            for key,full in [("full",True),("physical",False)]:
                v = next((v for v,b in candidates.items()
                          if b["depth"]<depth and b["reserve" if full else "wood"]>0),None)
                prediction[key] = dict(cut=v) if v else dict(boxes=exclude(depth,full))
            yield dict(request=inputs,expected=prediction)


if __name__ == "__main__":
    for p in batch():
        print(json.dumps(p,separators=(",",":")))

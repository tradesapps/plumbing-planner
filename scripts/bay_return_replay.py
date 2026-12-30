"""Replay a selected 304, 321 and 601 connection from five cuts.
Unlike the inverse calculation this follows the gravity branch forward and
the main from its upstream end. No stored bend centers or cut ranges enter.
"""
from math import dist,hypot,sqrt
import sys
import json
from bay_return_controls import along, heading, unit


def replay(row):
    site=row["site"]
    p=site["section"]
    main=site["main"]
    sign=main["sign"]
    hand=1 if main["x"]>p["gates"][-1]["x"] else -1
    g=p["grade"]/12
    def direction(yaw):
        x,d,z=unit(yaw,g)
        return x*hand,-d,z*sign
    inbound=direction(heading(0,g))
    parallel=direction(0)
    branch=direction(-row["side"]*heading(sqrt(.5),g))
    origin=tuple(row["inlet"][s] for s in "xyz")
    feed,run,cut,front,back=row["lengths"]
    assert min(feed-.75,run-1.5,cut-1.5,front-1.5,back-1.5)>=-1e-8
    B,C=(.8125,4.65625) if row["source"]=="print" else (.88,4.63)
    first=along(origin,inbound,feed+3.25)
    second=along(first,parallel,3.25+run+1.5)
    joint=along(second,branch,1.5+cut+C)
    mainStart=(main["x"],-main["depth"],main["z"])
    mainJoint=along(mainStart,parallel,front+5-B)
    mainEnd=along(mainJoint,parallel,B+back)
    target=(main["x"],-main["depth"]-main["length"]*g,main["z"]+sign*main["length"])
    error=max(dist(joint,mainJoint),dist(mainEnd,target),abs((joint[2]-main["z"])*sign-row["station"]))
    assert error<1e-8
    for gate in p["gates"]:
        for face in [-.5,.5]:
            t=(gate["x"]+face*p["width"]-origin[0])/inbound[0]
            assert -1e-9<=t<=feed-.75+1e-9
            x,y,z=along(origin,inbound,t)
            radial=hypot(y+gate["depth"],z-site["boresZ"])
            assert radial+1.1875/abs(inbound[0])<=gate["diameter"]/2+1e-9
    return error


if __name__=="__main__":
    rows=json.load(open(sys.argv[1]) if len(sys.argv)>1 else sys.stdin)
    if isinstance(rows,dict):
        rows=[rows]
    print(len(rows),"connections, maximum error",max(map(replay,rows)))

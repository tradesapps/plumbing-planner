"""Forward reconstruction of 706X + 321 + reducing 601 from five cut lengths.
Only verifies the selected dimension model and the displayed centerline checks.
"""
from math import dist,hypot,sqrt
import sys
import json
from bay_return_controls import along, unit, dot


def replay(row):
    site=row["site"]
    p=site["section"]
    main=site["main"]
    sign=main["sign"]
    hand=1 if main["x"]>p["extent"]["shower"] else -1
    g=p["grade"]/12
    grades=row.get("grades",dict(feed=p["grade"],diagonal=p["grade"]))
    feed_g=grades["feed"]/12
    diag_g=grades["diagonal"]/12
    assert min(feed_g,diag_g)>=g-1e-12
    def direction(yaw,pitch):
        x,d,z=unit(yaw,pitch)
        return x*hand,-d,z*sign
    parallel=direction(0,g)
    arm_axis=direction(0,feed_g)
    lo,hi=0.,3.141593
    for _ in range(70):
        yaw=(lo+hi)/2
        if dot(parallel,direction(yaw,diag_g))>sqrt(.5):
            lo=yaw
        else:
            hi=yaw
    branch=direction((lo+hi)/2,diag_g)
    assert abs(dot(arm_axis,branch)-sqrt(.5))<1e-10
    down=(0,-1/hypot(1,feed_g),-sign*feed_g/hypot(1,feed_g))
    assert abs(dot(down,arm_axis))<1e-12
    shower=(p["extent"]["shower"],row["deck"],site["fixtureZ"])
    drop,feed,link,front,back=row["lengths"]
    assert min(drop-.75,feed-1.5,link-1.5,front-1.5,back-1.5)>=-1e-8
    assert row["source"] in ("print","table")
    A,B,C=(6.59375,.8125,4.65625) if row["source"]=="print" else (6.81,.88,4.63)
    stop=along(shower,down,drop)
    trap=along(stop,down,-2.5)
    arm=along(trap,arm_axis,A)
    turn=along(arm,arm_axis,feed+1.5)
    joint=along(turn,branch,1.5+link+C)
    main_start=(main["x"],-main["depth"],main["z"])
    main_joint=along(main_start,parallel,front+5-B)
    main_end=along(main_joint,parallel,B+back)
    target=(main["x"],-main["depth"]-main["length"]*g,main["z"]+sign*main["length"])
    err=max(dist(joint,main_joint),dist(main_end,target),abs((joint[2]-main["z"])*sign-row["station"]))
    assert err<1e-8
    # Express the deck ellipse directly in the feed plane.
    travel=row["deck"]*feed_g
    assert 2*travel+2.375*hypot(1,feed_g)<=row["hole"]+1e-10
    margin=row["hole"]-2*travel-2.5*hypot(1,feed_g)
    assert abs(margin-row["diameterMargin"])<1e-9
    end=0 if sign<0 else site["extent"]
    for gate in p["gates"]:
        for origin,radius in [(arm,1.1875),(main_start,1.75)]:
            assert abs(origin[0]-gate["x"])-p["width"]/2-radius>=.25-1e-9
        # Entire straight link is on the far side before it crosses any
        # of the member center planes. Check both faces independently.
        for face in [-.5,.5]:
            length=(gate["x"]+face*p["width"]-turn[0])/branch[0]
            assert 0<=length<=1.5+link+C
            pt=along(turn,branch,length)
            assert (pt[2]-end)*sign>=1.1875+.25-1e-9
    assert (turn[2]-end)*sign>=4-1e-9
    assert (joint[2]-end)*sign>=5-B+1.5+2.25+.25-1e-9
    if "trapScreen" in row:
        body=row["trapScreen"]
        b=4.75 if row["source"]=="print" else 4.88
        for x,bound in [(0,"upper"),(A,"lower")]:
            low=along(along(trap,arm_axis,x),down,b)
            measured=p["joistDepth"]-body["required"]+low[1]-1.25
            assert abs(measured-body[bound])<1e-8
    return err


if __name__=="__main__":
    rows=json.load(open(sys.argv[1]) if len(sys.argv)>1 else sys.stdin)
    if isinstance(rows,dict):
        rows=[rows]
    print(len(rows),"connections, maximum error",max(map(replay,rows)))

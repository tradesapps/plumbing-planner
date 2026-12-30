"""Audit upright bend choices from the exported lengths, without the interval solver."""
from math import atan2, cos, sin, pi, hypot, dist, sqrt
from reverse_replay import replay, dot, along, pt, root
import sys
import json


def extension(row, stop, up):
    x=row["extension"]
    wall=row["low"]["wall"]["face"]
    frame=row["low"]["bay"]
    plate=frame["plate"]+row["settings"]["deck"]
    top=row["settings"]["deck"]+24
    cut=row["cuts"][-1]
    old=along(stop,up,x["oldCut"]-cut)
    err=max(dist(old,pt(x["oldEnd"])),abs(old[1]-(top-12)))
    if x["held"]:
        assert x["oldEnd"] == row["tip"] and x["oldCut"] == cut
    assert 1.374<=cut<=x["oldCut"]+1e-10
    assert up[1]+1e-12>=hypot(up[0],up[2])
    assert x["name"] in ("321","324","326-324","324-324")
    assert x["hand"] in (-1,0,1)
    a=(1.125 if row["settings"]["source"]=="print" else 1.13) if x["name"]=="321" else .5
    first=along(stop,up,a)
    if x["name"] in ("321","324"):
        assert x["hand"]==0 and x["link"] is None
        err=max(err,abs(up[1]-cos(pi/(4 if x["name"]=="321" else 8))))
        second=first
    else:
        # Solve the intermediate leg by its plan azimuth. Its final
        # elevation must be 67.5 degrees for the second turn to be plumb.
        phi=atan2(up[2],up[0])
        def axis(d):
            return (sin(pi/8)*cos(phi+d),cos(pi/8),sin(pi/8)*sin(phi+d))
        def miss(d):
            return dot(up,axis(d))-cos(pi/8)
        d=0 if x["hand"]==0 else x["hand"]*root(miss,0,pi)
        err=max(err,abs(miss(d)))
        assert x["link"]==(1.5 if x["name"]=="324-324" else None)
        second=along(first,axis(d),1.75 if x["link"] is None else 1+x["link"])
    seat=along(second,(0,1,0),a)
    end=along(seat,(0,1,0),x["upperCut"])
    err=max(err,dist(seat,pt(x["plumbStop"])),dist(end,pt(x["terminal"])),abs(end[1]-top))
    assert err<1e-8 and x["upperCut"]>=.687
    # Check the entire X projection against each post rather than
    # selecting a containing stud bay in advance.
    lip=along(stop,up,-.687)
    extents=[1.25*sqrt(1-v*v) for v in up]
    body=[stop,first,second,seat]
    for k in range(3):
        lo=min(lip[k]-extents[k],min(v[k] for v in body)-1.25)
        hi=max(lip[k]+extents[k],max(v[k] for v in body)+1.25)
        if k==0:
            for n in frame["studs"]:
                assert hi<=n-frame["studWidth"]/2+1e-9 or lo>=n+frame["studWidth"]/2-1e-9
        if k==1:
            assert lo>=plate-1e-9
        if k==2:
            assert lo>=-1e-9 and hi<=wall+1e-9
    return err


if __name__=="__main__":
    rows=json.load(sys.stdin if len(sys.argv)==1 else open(sys.argv[1]))
    if isinstance(rows,dict):
        rows=[rows]
    print(len(rows),"risers. Maximum closure error",max(replay(r,continuation=extension) for r in rows))

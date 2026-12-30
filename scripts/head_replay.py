"""Reconstruct the two bends from exported cuts and a final bearing."""
import json
from math import atan, atan2, cos, sin, pi, hypot, dist, sqrt
import sys

from riser_replay import replay, extension, pt, along, dot, root


def check(row):
    err=replay(row,continuation=extension)
    upper=row["upper"]
    riser=row["extension"]
    assert upper["fixed"]==[riser["plumbStop"],riser["terminal"]]
    a=1.13 if row["settings"]["source"]=="table" else 1.125
    d=upper["link"]+2*a
    run=upper["run"]
    assert upper["link"]>=1.374 and run>=.687 and riser["upperCut"]>=1.374
    xyz=pt(upper["station"])
    start=pt(riser["terminal"])
    slope=atan(1/48)
    # Solve the horizontal angle between the two pipe vectors
    # independently, then rotate this entire construction onto the mark.
    def vector(yaw,pitch):
        return (cos(pitch)*cos(yaw),sin(pitch),cos(pitch)*sin(yaw))
    def miss(yaw):
        return dot(vector(yaw,pi/4),vector(0,slope))-cos(pi/4)
    turn=upper["hand"]*root(miss,0,pi)
    first=along(start,(0,1,0),a)
    temp=along(along(first,vector(turn,pi/4),d),vector(0,slope),run+a)
    bearing=lambda p:atan2(p[2]-first[2],p[0]-first[0])
    phi=bearing(xyz)-bearing(temp)
    second=along(first,vector(turn+phi,pi/4),d)
    out=vector(phi,slope)
    seat=along(second,out,a)
    end=along(seat,out,run)
    err=max(err,dist(end,xyz),abs(end[0]-row["low"]["wall"]["stackX"]))
    data=row["low"]
    frame=data["bay"]
    depth=data["wall"]["face"]
    width=frame["studWidth"]
    body=[start,first,second,seat,along(seat,out,.687)]
    assert all(1.25-1e-9<=p[2]<=depth-1.25+1e-9 for p in body)
    rad=.95*hypot(out[0],out[1])
    assert all(rad-1e-9<=p[2]<=depth-rad+1e-9 for p in (seat,end))
    count=0
    short=False
    for x in frame["studs"]:
        assert all(p[0]-x>=width/2+1.25-1e-9 for p in body) or all(x-p[0]>=width/2+1.25-1e-9 for p in body)
        assert abs(x-end[0])>=.95+width/2-1e-9
        if (x-start[0])*(x-end[0])>=0:
            continue
        count+=1
        hole=next(h for h in upper["holes"] if h["p"]["x"]==x or abs(h["p"]["x"]-x)<1e-9)
        center=along(seat,out,(x-seat[0])/out[0])
        diameter=upper["diameter"]
        assert diameter/2-1e-9<=center[2]<=depth-diameter/2+1e-9
        # Centered square drill. The farthest ellipse radius is parallel
        # to the displacement of its center on either post face.
        def need(od):
            return (od+width*hypot(out[1],out[2]))/abs(out[0])
        err=max(err,dist(center,pt(hole["p"])),abs(need(1.9)-hole["physical"]),abs(need(2.025)-hole["target"]))
        assert need(1.9)<=diameter+1e-9
        short |= need(2.025)>diameter+1e-9
    assert count==len(upper["holes"])
    assert upper["status"]==("allowance" if short else "conditional")
    assert err<1e-8
    return err


if __name__=="__main__":
    rows=json.load(sys.stdin if len(sys.argv)==1 else open(sys.argv[1]))
    if isinstance(rows,dict):
        rows=[rows]
    print(len(rows),"upper runs. Maximum error",max(check(row) for row in rows))

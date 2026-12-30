"""Reconstruct the two bends from exported cuts and a final bearing."""
import json
from math import atan, atan2, cos, sin, pi, hypot, dist, sqrt
import sys

from riser_replay import replay, extension, pt, along, dot, root


def radial(center,origin,out,od):
    """Max support of an oblique cut, in world YZ coordinates."""
    span=(center[0]-origin[0])/out[0]
    dy=origin[1]+span*out[1]-center[1]
    dz=origin[2]+span*out[2]-center[2]
    def support(t):
        y,z=cos(t),sin(t)
        return dy*y+dz*z+od/2*hypot(1,(out[1]*y+out[2]*z)/out[0])
    step=pi/24
    scan=[support(i*step) for i in range(48)]
    best=max(scan)
    if best-min(scan)<1e-13:
        return best
    for i,v in enumerate(scan):
        if v<scan[i-1] or v<scan[(i+1)%48]:
            continue
        a,b=(i-1)*step,(i+1)*step
        for _ in range(47):
            p=(2*a+b)/3
            q=(a+2*b)/3
            if support(p)<support(q):
                a=p
            else:
                b=q
        best=max(best,support((a+b)/2))
    return best


def check(row):
    err=replay(row,continuation=extension)
    upper=row["upper"]
    riser=row["extension"]
    assert upper["fixed"]==[riser["plumbStop"],riser["terminal"]]
    source=upper.get("source",row["settings"]["source"])
    assert source in ("table","print")
    a=1.13 if source=="table" else 1.125
    d=upper["link"]+2*a
    run=upper["run"]
    assert upper["link"]>=1.374 and run>=.687 and riser["upperCut"]>=1.374
    xyz=pt(upper["station"])
    start=pt(riser["terminal"])
    pitch=upper.get("pitch",.25)
    assert .25<=pitch<=.26
    slope=atan(pitch/12)
    # Solve the horizontal angle between the two pipe vectors
    # independently, then rotate this entire construction onto the mark.
    def vector(yaw,pitch):
        return (cos(pitch)*cos(yaw),sin(pitch),cos(pitch)*sin(yaw))
    def miss(yaw):
        return dot(vector(yaw,pi/4),vector(0,slope))-cos(pi/4)
    turn=upper["hand"]*root(miss,0,pi)
    first=along(start,(0,1,0),a)
    tie=upper.get("tie")
    entry=0
    if tie:
        printed=source=="print"
        assert tie["part"] in ("321","323") and tie["hand"] in (-1,1)
        street=tie["part"]=="323"
        A,B,C=(4.25,1.03125,3.375) if printed else (4.38,1.06,3.44)
        entry=(1.0625 if printed else 1.13) if street else a
        exit_length=(1.875 if printed else 1.88) if street else a
        assert tie["cut"]==0 if street else tie["cut"]>=1.374
        rear=exit_length+tie["cut"]+C
        bank=tie["hand"]*abs(turn)
        assert run>=1.374
    temp=along(along(first,vector(turn,pi/4),d),vector(0,slope),run+a+entry)
    if tie:
        temp=along(temp,vector(bank,pi/4),rear)
    bearing=lambda p:atan2(p[2]-first[2],p[0]-first[0])
    phi=bearing(xyz)-bearing(temp)
    second=along(first,vector(turn+phi,pi/4),d)
    out=vector(phi,slope)
    seat=along(second,out,a)
    end=along(seat,out,run)
    join=end
    if tie:
        third=along(end,out,entry)
        diag=vector(phi+bank,pi/4)
        join=along(third,diag,rear)
        assert abs(dot(diag,out)-cos(pi/4))<1e-12
        checks={"below":along(join,(0,1,0),B-A),"above":along(join,(0,1,0),B),
                "branchStop":along(join,diag,-C),"socket":along(join,diag,-C-.687),
                "third":third,"spigot":along(third,diag,exit_length),"join":join,"stop":end,"branch":diag}
        for name,point in checks.items():
            err=max(err,dist(pt(tie[name]),point))
        frame=row["low"]["bay"]
        pts=[along(end,out,-.687),end,third,join,checks["socket"],checks["spigot"],checks["branchStop"]]
        face=row["low"]["wall"]["face"]
        assert 1.5-1e-9<=join[2]<=face-1.5+1e-9
        assert all(1.25-1e-9<=p[2]<=face-1.25+1e-9 for p in pts)
        lo=min(join[0]-1.5,min(p[0] for p in pts)-1.25)
        hi=max(join[0]+1.5,max(p[0] for p in pts)+1.25)
        assert all(x+frame["studWidth"]/2<=lo+1e-9 or x-frame["studWidth"]/2>=hi-1e-9 for x in frame["studs"])
    err=max(err,dist(join,xyz),abs(join[0]-row["low"]["wall"]["stackX"]))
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
        if "fixedPosts" in row:
            center=pt(hole["p"])
        diameter=upper["diameter"]
        assert diameter/2-1e-9<=center[2]<=depth-diameter/2+1e-9
        # Centered square drill. The farthest ellipse radius is parallel
        # to the displacement of its center on either post face.
        def need(od):
            if "fixedPosts" in row:
                return 2*max(radial((x+side*width/2,*center[1:]),seat,out,od) for side in [-1,1])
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

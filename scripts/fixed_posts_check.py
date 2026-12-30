"""Compare the six physical slices and allowance slices in every layout."""
import json
import sys
from head_replay import radial,pt,check

rows=json.load(sys.stdin)
ref=next(r for r in rows if r["shift"]==r["last"]==0 and r["cut"]==4.625)
worst=0
verified=0
for r in rows:
    for i,faces in enumerate(r["faces"]):
        for j,face in enumerate(faces):
            x,y,z=pt(ref["faces"][i][j]["center"])
            center=x,y,z+(r["last"] if i==2 else 0)
            assert center==pt(face["center"])
            for name,od in [("gap",1.9),("reserve",2.025)]:
                err=abs(face[name]-(1.0625-radial(center,pt(r["origin"]),pt(r["out"]),od)))
                worst=max(worst,err)
                assert err<1e-9
    if r["packet"]:
        assert r["packet"]["upper"]["fixed"]==ref["packet"]["upper"]["fixed"]
        check(r["packet"])
        verified+=1
print(len(rows)*12,"face comparisons, max error",worst,verified,"routes verified")

"""Independent swept-interval checks of the synthetic split upright."""
from cross_b_check import inspect,pt
from collections import Counter
import json,sys

counts=Counter()
L=29/16
half=L/2
eps=1e-9
for line in sys.stdin:
    batch=json.loads(line)
    packet=batch["packet"]
    inspect(packet)
    t=packet["crossingB"]
    pipes=t["pipes"]
    lo=pt(t["connector"]["b"])[1]
    hi=pt(pipes[0]["b"])[1]+.5-2.75
    x,y,z=pt(pipes[0]["a"])
    assert lo-y==27/32 and 12+1.5<=x<=26.5-1.5
    assert z+1.5<=3.5 and z-1.5>=-t["extra"]
    bottom,top=[pt(v)[1] for v in t["vent"]]
    assert hi<bottom-.95 and lo>2.25
    assert pt(pipes[2]["a"])[1]-.5+2.75<bottom-.95
    assert pt(pipes[2]["b"])[1]+.5-2.75-.75>top+.95
    counts["layouts"]+=1
    for case in batch["checks"]:
        p=case["v"]
        n=p["piece"]
        # Intersect permissible seam intervals directly. Each sleeve
        # has an initial axial interval and a final half-on-each interval.
        left=p["park"] in ("inside","low")
        right=p["park"] in ("inside","high")
        intervals=[(-half,half),(n-half,n+half),
                   (0,L) if left else (-L,0),(n-L,n) if right else (n,n+L)]
        min_y=max(lo-a for a,b in intervals)
        max_y=min(hi-b for a,b in intervals)
        possible=intervals[2][1]<=intervals[3][0] and n>=L and min_y<=max_y+eps
        assert p["pass"]==possible,(n,p)
        counts["checks"]+=1
        if not possible:
            assert "poses" not in case
            continue
        counts["paths"]+=1
        s=p["s"]
        assert min_y-eps<=s<=max_y+eps
        assert abs(sum(p["cuts"])-pipes[0]["length"])<eps
        frames=case["poses"]
        assert frames[0]["rise"]==27/32 and frames[0]["fall"]==-.75
        for f in frames:
            counts["poses"]+=1
            assert s+f["rise"]<=s+n+f["fall"]
            if f["show"]:
                assert f["rise"]==f["fall"]==0 and 0<=f["front"]<=6
            a,b=f["lowSleeve"],f["highSleeve"]
            for v in [a,b]:
                if not v["visible"]: continue
                assert f["rise"]==f["fall"]==0
                assert lo-eps<=v["dy"]-half and v["dy"]+half<=hi+eps
                if v["dz"]>eps:
                    assert s-eps<=v["dy"]-half and v["dy"]+half<=s+n+eps
                if f["show"] and f["front"]>eps and v["dz"]!=f["front"]:
                    assert v["dz"]==0 and (v["dy"]+half<=s+eps or v["dy"]-half>=s+n-eps)
            if a["visible"] and b["visible"]:assert a["dy"]+L<=b["dy"]+eps
        assert abs(a["dy"]-s)<eps and abs(b["dy"]-s-n)<eps
        assert a["dz"]==b["dz"]==f["front"]==0
assert counts["layouts"]==25 and counts["checks"]==1000
print(dict(counts))

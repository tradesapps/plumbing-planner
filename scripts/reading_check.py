"""Audit hole-center error claims with world-plane support and bearing intervals."""
import sys
import json
from collections import Counter
from head_replay import check,pt,radial
from post_range_check import check_boxes

data=json.load(sys.stdin)
seed=pt(data["seed"])
holes=list(map(pt,data["holes"]))
counts=Counter()
for row in data["rows"]:
    e=row["radius"]
    state=row["status"]
    counts[state]+=1
    packet=row["packet"]
    if packet:
        check(packet)
        assert abs(packet["fixedPosts"]["lastError"]-row["error"])<=e
        u=packet["upper"]
        assert pt(u["fixed"][1])==seed
        assert abs(u["station"]["z"]-row["shift"]-1.53125)<1e-9
        assert u["hand"]==u["tie"]["hand"]==-1
        assert 4.375<=u["link"]<=4.875
        assert not row["full"] or u["status"]=="conditional"
        for i,p in enumerate(u["holes"]):
            x,y,z=holes[i]
            offset=packet["fixedPosts"]["lastError"] if i==2 else 0
            assert pt(p["p"])==(x,y,z+offset)
    if state=="stable":
        assert packet and packet["fixedPosts"]["lastError"]==row["error"]
        assert all(min(v["reserve" if row["full"] else "gap"],v["wood"])>e for v in packet["upper"]["holes"])
    elif state=="excluded":
        assert packet is None
        check_boxes(row,seed,holes,e)
    elif state=="flips":
        assert packet and abs(row["failedAt"]-row["error"])<=e
        assert packet["fixedPosts"]["lastError"]!=row["failedAt"]
        check_boxes(dict(row,error=row["failedAt"]),seed,holes)
    else:
        assert state=="unresolved"
    if row["noCut"]:
        check_boxes(row,seed,holes,-e)
print(counts)

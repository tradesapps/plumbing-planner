"""Compare baseline and rebalanced choices in the same order and stations."""
from collections import Counter
import json
import sys

stats=Counter()
with open(sys.argv[1],encoding="utf8") as a,open(sys.argv[2],encoding="utf8") as b:
    for x,y in zip(a,b,strict=True):
        r,s=json.loads(x),json.loads(y)
        assert (r["id"],r["trial"])==(s["id"],s["trial"])
        old,new=r["selected"],s["selected"]
        if not old:
            assert not new
            stats["empty"]+=1
            continue
        for k in ("status","A","B","offsetSide"):
            assert old[k]==new[k]
        for k in ("gap","body","clearance"):
            assert new[k]+1e-9>=old[k]
        assert not s["cutoff"]
        stats["trials"]+=1
        stats["improved"]+=int(new["gap"]>old["gap"]+1e-9)
        stats["tightBefore"]+=int(old["gap"]<1/16)
        stats["tightAfter"]+=int(new["gap"]<1/16)
print(json.dumps(stats))

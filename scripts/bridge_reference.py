"""Four controlled bores per hidden route with identical bridge endpoints.
The two narrow diameters are boundary challenges, not drilling advice."""
import json
import math
import sys
from collections import Counter
from hold_reference import samples
from pair_reference import construct, distance

grid = "--grid" in sys.argv
seed = 2321236 if "--fresh" in sys.argv else 2321235


def cases():
    for s in samples(seed):
        g = s["reference"]
        for key, full in (("ordinary", True), ("close", True),
                          ("small", False), ("edge", False)):
            site = {}
            for side in "AB":
                lean = g["grades"][side] / 12
                d = (2.5 if full else 2.375) * math.hypot(1, lean) + 2.25 * lean
                x = g["axes"][side]
                center = round(x * 32)/32 if grid else round(x,6)
                extra = 2*abs(x-center) if grid else 0
                precise = math.ceil((d + .002 + extra) * 1e6) / 1e6
                diameter = {"ordinary":2.625, "small":2.5}.get(key, precise)
                site[side] = dict(x=center, diameter=diameter)
            witness = construct(site,g["grades"],g["cut"],g["axes"],g["bends"])
            assert min(c["physical"] for c in witness["checks"]) > 0
            assert (min(c["allowance"] for c in witness["checks"]) > 0) == full
            assert witness["tubes"]["bridge"] == g["tubes"]["bridge"]
            yield dict(id=s["id"]+"-"+key, site=site, kind=key,
                       expected="fit" if full else "reserve",
                       reference=dict(axes=g["axes"], grades=g["grades"],
                                      cut=g["cut"], bends=g["bends"], **witness))


def audit(f):
    high = 0
    count = 0
    stats = {}
    for s in cases():
        row = json.loads(next(f))
        assert row["id"] == s["id"]
        q = row["selected"]
        a = stats.setdefault(s["kind"], Counter())
        a[q["status"] if q else "miss"] += 1
        a["cutoff"] += int(row["cutoff"])
        a["probes"] += row["tried"]
        if not q:
            continue
        gold = construct(s["site"], {k:q[k]["grade"] for k in "AB"}, q["cut"],
                         {k:q[k]["x"] for k in "AB"}, q["offsetSide"])
        assert min(c["physical"] for c in gold["checks"]) >= -1e-9
        full = min(c["allowance"] for c in gold["checks"]) >= -1e-9
        assert q["status"] == ("fit" if full else "reserve")
        assert set(gold["tubes"]) == set(row["ends"])
        for k,p in gold["tubes"].items():
            assert p["size"] == row["ends"][k]["size"]
            high = max(high, *(distance(p[j],row["ends"][k][j]) for j in ("a","z")))
        for j in ("a","z"):
            assert distance(gold["tubes"]["bridge"][j],s["reference"]["tubes"]["bridge"][j]) < 1e-9
        count += 1
    assert not f.read().strip()
    assert high < 1e-8
    print(json.dumps(dict(seed=seed, grid=grid, replayed=count, maxError=high, groups=stats),indent=2))


if __name__=="__main__":
    if "--audit" in sys.argv:
        with open(sys.argv[sys.argv.index("--audit")+1], encoding="utf8") as file:
            audit(file)
    else:
        print(json.dumps(list(cases()), allow_nan=False))

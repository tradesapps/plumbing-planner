"""Check every candidate and replay the selected full assemblies from stdin."""
import hashlib
import json
import sys
from collections import Counter
from functools import lru_cache
from math import dist
from pathlib import Path
from freeze_pins import upper, holes
from cross_b_check import inspect, pt

frozen = Path("tests/pass/pins/frozen.ndjson").read_bytes()
assert hashlib.sha256(frozen).hexdigest() == "69ce439271d8fa2b2f72b4de07363beea41ba43438349797deb83dde3bc894de"
ref = map(json.loads, frozen.splitlines())
known = lru_cache(None)(upper)
counts = Counter()
results = Counter()
drops = {}
worst = 0
fixed = None
for item, trial in zip(ref, map(json.loads, sys.stdin), strict=True):
    p = item["request"]
    goal = item["expected"]
    assert p == trial["request"]
    drop = trial["drop"]
    assert drops.setdefault(p["drop"], drop) == drop
    assert trial["vent"]["cut"] == p["cut"]
    for mode in ("held","grid","released"):
        m = trial[mode]
        counts[(mode,m["status"])] += 1
        ready = []
        for r in m["records"]:
            assert r["index"] == p["drop"] and drop == r["ends"]["drop"]
            vent = r["ends"]["vent"]
            if mode == "held":
                assert trial["vent"] == vent
                g = goal
            else:
                g = known(vent["cut"])
            a, b = g["ends"]
            assert len(vent["ends"]) == 2
            x = 25 if r["turn"] == "rolled" else drop[0][0]
            need = g["depth"]+(25-x)*(b[2]-a[2])/(b[0]-a[0])
            worst = max(worst, dist(a, vent["ends"][0]), dist(b, vent["ends"][1]),
                        abs(r["minimum"]-need), abs(r["reserve"]-g["reserve"]), abs(r["wood"]-g["wood"]))
            assert worst < 1e-8
            status = "clash" if need>p["depth"] else "allowance" if g["reserve"]<0 else "pass"
            assert status == r["status"] and g["wood"]>=0
            if status == "pass": ready.append(r)
            counts["records"] += 1
        assert bool(ready) == bool(m["packet"]) == (m["status"] == "pass")
        if ready:
            packet = m["packet"]
            pick = packet["selection"]
            pins = packet["pins"]
            assert pick["id"] == m["chosen"]
            assert any(pick["ends"] == r["ends"] and pick["turn"] == r["turn"] for r in ready)
            same = [pins[k] for k in ("fixedFeed","initialB","riser","holes")]
            if fixed is None: fixed = same
            assert same == fixed and list(map(pt,pins["holes"])) == holes
            if mode == "held": assert pins["vent"] == trial["vent"]["ends"]
            wall = packet["wallB"]
            start = pt(wall["wall"])
            assert list(start) == drop[0] and pins["drop"] == drop
            assert dist((start[0],start[1]-wall["beforeBends"][0],start[2]),drop[1])<1e-9
            worst = max(worst,inspect(packet,packet["crossingB"]["vent"]))
            counts["replayed"] += 1
    h, g, v = (trial[k]["status"] for k in ("held","grid","released"))
    assert h == goal["held"]
    wanted = "pass" if "cut" in goal["full"] else "allowance" if "cut" in goal["physical"] else "clash"
    assert v == wanted, (p,v,wanted)
    assert trial["released"]["coverage"] == ("found" if wanted == "pass" else "excluded")
    if v != "pass":
        assert trial["released"]["physical"] == ("found" if wanted == "allowance" else "excluded")
    results[(h,g,v)] += 1
assert len({str(v) for v in drops.values()}) == 5
print(counts, "\nheld / grid / released", results, "\nmaximum residual", worst)

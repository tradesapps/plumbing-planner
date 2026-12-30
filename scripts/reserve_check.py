"""Independently count bare seats and the remaining clearance at tight stations."""
import json,sys
from math import hypot
from collections import Counter
from flat_main_check import distances

c=1/hypot(1,1/48)
totals=Counter()
for line in sys.stdin:
    x=json.loads(line)
    # March from B along the graded receiver. Subtract B’s downstream
    # stop, both insertions, A's body and a full seated tail.
    room=(144-x["b"])/c-.88-3-5-1.5-x["near"]
    assert abs(room-x["space"])<1e-9
    assert abs(x["tail"]-1.5-x["near"])<1e-9
    if room>0:
        gaps=distances({"a":x["a"],"b":x["bLeg"]})
        assert abs(min(gaps)-room)<1e-9 and max(gaps)>0
        assert abs(x["deficit"]+room-.25)<1e-9
        assert abs(x["planChange"]/c+room-.25)<1e-9
        assert x["rows"]==5
        totals["clear but short"]+=1
        if not x["near"]:totals["base"]+=1
    else:
        assert x["rows"]==0
        totals["seats short"]+=1
assert totals["base"]==8 and totals["clear but short"]+totals["seats short"]==136
print(dict(totals))

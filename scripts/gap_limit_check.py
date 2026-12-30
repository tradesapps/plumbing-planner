"""Confirm the offered cut, then eliminate every order at the upper limit."""
from itertools import product
import json, sys
from freeze_returns import A
from reference_fit_check import FAMILY,replay,exclude

cases={q["id"]:q for q in json.load(open("tests/triple/returns/B-inputs.json"))}
seen=set()
for row in map(json.loads,sys.stdin):
    key,source=row['id'],row['source']
    assert (key,source) not in seen
    seen.add((key,source))
    q=cases[key]
    stops=FAMILY if source=="family" else A
    lower,upper=row["lower"],row["upper"]
    if lower is not None:
        replay(row,q,stops,lower)
        assert 0<upper-lower<.001
    else:assert upper==0 and row["status"]=="excluded"
    boxes=sum(exclude(q,order,upper,stops) for order in product(A,repeat=3))
    print(key,source,lower,upper,boxes)
assert seen==set(product(["B05","B26","B29"],["print","family"]))

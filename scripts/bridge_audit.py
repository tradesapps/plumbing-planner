"""Check the full area of each exclusion. Requires mpmath 1.3.0."""
import sys
import json
from collections import Counter
from roll_audit import frame
from reverse_replay import replay


def coverage(cells, unit):
    # Every open strip between consecutive span endpoints must contain
    # a gap-free stack of closed tangent intervals. Include the faces.
    cuts = sorted({n for c in cells for n in c["span"]})
    assert cuts[0] == 8*unit and cuts[-1] == 10*unit
    for first, last in zip(cuts, cuts[1:]):
        stop = -unit
        active = sorted((c["a"], c["b"]) for c in cells
                        if c["span"][0] <= first and last <= c["span"][1])
        for a,b in active:
            assert stop == a < b
            stop = b
        assert stop == unit


def check(row):
    assert row["unit"] == 2**40
    if row["status"] == "found":
        pkt = row["witness"]
        for k in ("r","settings","low","entry"):
            assert pkt[k] == row[k]
        assert pkt["choice"]["tail"] == row["choice"]["tail"]
        assert 8 <= pkt["choice"]["span"] <= 10
        assert abs(pkt["choice"]["roll"]) <= 45 and pkt["behind"] == 6
        replay(pkt, row["reserve"])
        return
    assert row["witness"] is None
    if row["status"] != "excluded":
        assert row["status"] in ("budget","unresolved")
        return
    cells = row["cells"]
    coverage(cells,row["unit"])
    cache = {}
    for cell in cells:
        span = tuple(cell["span"])
        assert span[0] < span[1]
        if span not in cache:
            cache[span] = frame({**row,"span_box":list(span)})
        assert cache[span](cell),cell


if __name__ == "__main__":
    rows = json.load(sys.stdin)
    for r in rows:
        check(r)
    print(dict(Counter(r["status"] for r in rows)),
          sum(len(r["cells"]) for r in rows),"exclusion boxes verified")

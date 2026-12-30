"""#232 known failures and known recoveries from the very same fixed pipes.

Change only two aligned bores. Compare projected pipe edges at the outer
faces of the plate and deck independently of the midplane implementation.
"""
import json
from math import hypot
import sys

from four_reference import challenge, SEED
from pair_reference import construct, distance


def sweep():
    for s in challenge():
        if s["expected"] != "fit":
            continue
        drop = s["known"]["ends"]["B.drop"]
        a, b = drop["a"], drop["z"]
        dx = (b["x"] - a["x"]) / (b["y"] - a["y"])
        edges = [a["x"] + (y - a["y"]) * dx for y in (1.5, -.75)]
        center = s["axes"]["B"]
        # Offset the bore by tape increments first, then straddle each
        # transition at both ends of the available travel by 2 microinches.
        positions = [("tape", center + i/64) for i in range(-8, 9)]
        for diameter in (2.375, 2.5):
            span = (2.625 - diameter * hypot(1, dx)) / 2
            for limit in (max(edges) - span, min(edges) + span):
                for step in (-.000002, .000002):
                    positions.append(("edge", limit + step))
        for j, (group, x) in enumerate(positions):
            x = round(x, 6)
            site = {k: dict(x=s["axes"][k], diameter=2.625) for k in "AB"}
            site["B"]["x"] = x
            room = 2.625/2 - max(abs(z - x) for z in edges)
            air, spare = [room - d/2 * hypot(1, dx) for d in (2.375, 2.5)]
            expected = "wood" if air < 0 else "reserve" if spare < 0 else "fit"
            params = dict(id=f'{s["id"]}-{j}', site=site, vents=s["known"]["grades"],
                          pins=[s["pin"], dict(id="B.drop", **drop)])
            yield params, group, air, spare, expected, s["axes"]


def audit(path):
    counts = {}
    max_gap_error = max_error = mismatches = cutoffs = 0
    with open(path, encoding="utf8") as trace:
        for p, group, air, spare, expected, axes in sweep():
            for locked in (True, False):
                row = json.loads(next(trace))
                assert (row["id"], row["locked"]) == (p["id"], locked)
                kind = group + ("-measured" if locked else "-free")
                stats = counts.setdefault(kind, dict(fit=0, reserve=0, wood=0))
                stats[expected] += 1
                cutoffs += row["cutoff"]
                max_gap_error = max(max_gap_error, abs(row["air"]-air), abs(row["spare"]-spare))
                q = row["selected"]
                if (q and q["status"] != expected) or (not q and expected != "wood") or row["hit"] != (expected == "wood"):
                    mismatches += 1
                    if mismatches <= 3:
                        print(p["id"], locked, expected, q and q["status"], row["hit"], file=sys.stderr)
                if not q:
                    continue
                grades = {k: q[k]["grade"] for k in "AB"}
                if locked:
                    assert grades == p["vents"]
                r = construct(p["site"], grades, dict(A=q["cut"], B=q["secondCut"]), axes)
                assert set(r["tubes"]) == set(row["ends"])
                for pin in p["pins"]:
                    assert all(distance(row["ends"][pin["id"]][k], pin[k]) < 1e-9 for k in ("a","z"))
                for k, tube in r["tubes"].items():
                    assert tube["size"] == row["ends"][k]["size"]
                    for end in ("a", "z"):
                        max_error = max(max_error, distance(tube[end], row["ends"][k][end]))
        assert not trace.read().strip()
    print(json.dumps(dict(seed=SEED, layouts=192, counts=counts, mismatches=mismatches,
                          cutoffs=cutoffs, maxMarginError=max_gap_error, maxEndpointError=max_error), indent=2))
    assert mismatches == cutoffs == 0 and max_error < 1e-8 and max_gap_error < 1e-10


def sensitivity():
    # Count each tape position once. Whether vent axes were supplied has
    # no bearing on whether the already installed pipe clears those holes.
    report = {}
    for p, group, air, spare, expected, axes in sweep():
        if group != "tape":
            continue
        center = p["site"]["B"]["x"]
        x = axes["B"]
        travel = abs(x-center)
        left, right = x-(air+travel), x+(air+travel)
        for e in (0, 1/64, 1/32, 1/16):
            stats = report.setdefault(str(e), {})
            row = stats.setdefault(expected, dict(overlap=0, uncertain=0, clear=0, full=0))
            if center+e < left or center-e > right:
                row["overlap"] += 1
            elif center-e < left or center+e > right:
                row["uncertain"] += 1
            elif spare < e:
                row["clear"] += 1
            else:
                row["full"] += 1
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    if sys.argv[1:] == ["--sensitivity"]:
        sensitivity()
    elif len(sys.argv) == 1:
        for p, *_ in sweep():
            print(json.dumps(p))
    else:
        audit(sys.argv[1])

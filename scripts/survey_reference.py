"""Independent synthetic tape study. Stdlib Python. Input omits known grades."""
from collections import Counter
import json
from statistics import median
import sys
from hold_reference import samples
from pair_reference import construct, distance


def reading(s, step):
    arm = s["reference"]["tubes"]["A.arm"]
    def tick(v):
        return step * round(v / step)
    return dict(site=s["site"], id=s["id"], step=step,
                run=tick(arm["z"]["x"] - arm["a"]["x"]),
                drop=tick(arm["a"]["y"] - arm["z"]["y"]))


def audit(rows, step):
    totals = {k: Counter() for k in ("literal", "low", "mid", "high")}
    peak, grades, moves, disagreement, count = 0, [], [], 0, 0
    for s in samples():
        obs = reading(s, step)
        true = s["reference"]
        g = true["grades"]["A"]
        outcomes = set()
        for mode, group in totals.items():
            row = json.loads(next(rows))
            assert s["id"] == row["id"]
            cfg = row["s"]
            assert not cfg["pins"] and cfg["site"] == s["site"]
            assert cfg["reading"] == dict(mode=mode, **{k: obs[k] for k in ("run", "drop", "step")})
            b = row["survey"]["band"]
            assert b["lo"] - 1e-10 <= g <= b["hi"] + 1e-10
            if mode == "mid":
                grades.append(b["hi"] - b["lo"])
            group["cutoffs"] += int(row["cutoff"])
            group["probes"] += row["probes"]
            q = row["selected"]
            group[q["status"] if q else "miss"] += 1
            if mode != "literal":
                outcomes.add(q["status"] if q else "miss")
            if not q:
                continue
            gold = construct(s["site"], {k:q[k]["grade"] for k in "AB"}, q["cut"],
                             {k:q[k]["x"] for k in "AB"}, q["offsetSide"])
            assert min(c["physical"] for c in gold["checks"])>=-1e-9
            ok=min(c["allowance"] for c in gold["checks"])>=-1e-9
            assert q["status"]==("fit" if ok else "reserve")
            assert set(gold["tubes"])==set(row["ends"])
            for k,p in gold["tubes"].items():
                assert p["size"] == row["ends"][k]["size"]
                peak=max(peak,*(distance(p[j],row["ends"][k][j]) for j in ("a","z")))
            end=gold["tubes"]["A.arm"]["z"]
            miss=max(abs(end["x"]-10-obs["run"]),abs(24-end["y"]-obs["drop"]))
            assert miss <= (0 if mode=="literal" else step/2)+1e-9
            if mode=="mid":
                moves.append(distance(end,true["tubes"]["A.arm"]["z"]))
            count += 1
        disagreement+=len(outcomes)>1
    assert not rows.read().strip()
    assert peak<1e-8
    return dict(sites=len(grades), resolution=step, gradesContained=len(grades),
                groups=totals, disagreements=disagreement, replayed=count, maxReplayError=peak,
                medianGradeWidth=median(grades), medianMidpointError=median(moves),
                worstMidpointError=max(moves), withinNumericalTolerance=sum(d<1e-9 for d in moves))


if __name__=="__main__":
    unit = 1/16
    if len(sys.argv)>1:
        with open(sys.argv[1], encoding="utf8") as f:
            print(json.dumps(audit(f,unit),indent=2))
    else:
        print(json.dumps([reading(s,unit) for s in samples()]))

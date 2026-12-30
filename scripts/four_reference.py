"""#232 held link, both offsets. Fixed seed, no rejection sampling."""
import json
from random import Random
import sys
from pair_reference import construct, distance

SEED = 2321237
HOLD = "--hold-drop" in sys.argv


def challenge():
    rng = Random(SEED)
    for i in range(192):
        a,b=round(rng.uniform(22.5,25.25),6), round(rng.uniform(26.125,26.75),6)
        grades={k:rng.randint(369000,485000)/1e6 for k in "AB"}
        cuts=dict(A=rng.uniform(1.875,2.65),B=rng.uniform(3,3.5))
        for label,d in [("ordinary",2.625),("small",2.5)]:
            site=dict(A=dict(x=a,diameter=d),B=dict(x=b,diameter=d))
            axes = dict(A=a,B=b)
            held = []
            if HOLD:
                sign = 1 if (i//2)%2==0 else -1
                for k in ("AB" if i%2 else "B"):
                    held.append(k+".drop")
                    site[k]["x"] = round(axes[k]+(1 if k=="A" else -1)*sign/64,6)
            r=construct(site,grades,cuts,axes)
            assert len(r["tubes"])==19
            assert all(q["physical"]>0 and (q["allowance"]>0)==(label=="ordinary")
                       for q in r["checks"])
            yield dict(id=f"{label}-{i:03d}",site=site, pin=dict(id="bridge",**r["tubes"]["bridge"]),
                       fixed=[dict(id=k,**r["tubes"][k]) for k in held],
                       axes=axes, expected="fit" if label=="ordinary" else "reserve",
                       known=dict(grades=grades,cuts=cuts,ends=r["tubes"]))


def audit(path):
    groups={}
    max_error=0
    with open(path,encoding="utf8") as rows:
        for s in challenge():
            for locked in (True,False):
                row=json.loads(next(rows))
                assert (row["id"],row["locked"]) == (s["id"],locked)
                group=("measured" if locked else "free")+"-"+s["expected"]
                stats=groups.setdefault(group,dict(tests=0,excluded=0,hit=0,cutoff=0))
                stats["tests"]+=1
                stats["excluded"]+=row["excluded"]
                stats["cutoff"]+=row["cutoff"]
                q=row["selected"]
                if not q:
                    continue
                assert q["status"]==s["expected"]
                grades={k:q[k]["grade"] for k in "AB"}
                if locked:
                    assert grades==s["known"]["grades"]
                for p in s["fixed"]:
                    for end in ("a","z"):
                        assert distance(p[end],row["ends"][p["id"]][end])<1e-9
                r=construct(s["site"],grades,dict(A=q["cut"],B=q["secondCut"]),s["axes"])
                assert set(r["tubes"])==set(row["ends"])
                assert all(c["physical"]>0 and (c["allowance"]>=0)==(q["status"]=="fit")
                           for c in r["checks"])
                for k,p in r["tubes"].items():
                    assert p["size"]==row["ends"][k]["size"]
                    for end in ("a","z"):
                        max_error=max(max_error,distance(p[end],row["ends"][k][end]))
                        if locked:
                            max_error=max(max_error,distance(p[end],s["known"]["ends"][k][end]))
                        if k=="bridge":
                            assert distance(s["pin"][end],p[end])<1e-9
                stats["hit"]+=1
        assert not rows.read().strip()
    assert max_error<1e-8
    return dict(seed=SEED,layouts=192,groups=groups,maxError=max_error)


if __name__=="__main__":
    args=[x for x in sys.argv[1:] if x!="--hold-drop"]
    print(json.dumps(list(challenge()) if not args else audit(args[0]),indent=2))

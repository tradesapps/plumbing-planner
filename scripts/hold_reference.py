"""#232 prospective pin challenge. Generate known positives and independently
audit the routed cut endpoints and pin positions. Python 3.12, stdlib.
"""
import json
from random import Random
import sys
from pair_reference import construct, distance

SEED = 2321234 if "--fresh" in sys.argv else 2321233
PER_SHAPE = 128


def samples(seed=SEED):
    rng = Random(seed)
    for i in range(PER_SHAPE):
        for shape in ("direct", "A", "B"):
            a, b = rng.uniform(20.75,21.97), rng.uniform(30.64,31.60)
            cut = 0
            if shape == "A":
                a,b = rng.uniform(22.4,24.12),rng.uniform(28.2,30.11)
                cut = rng.uniform(1.8,2.78)
            if shape == "B":
                a,b = rng.uniform(24.7,25.34),rng.uniform(26.22,26.76)
                cut = 25.59 + 8 - b - 3 + rng.uniform(-.09,.09)
            site={key:dict(x=round(x,6),diameter=rng.randint(2650000,2750000)/1e6)
                  for key,x in [("A",a),("B",b)]}
            axes={k:site[k]["x"]+rng.uniform(-.018,.018) for k in "AB"}
            grades={k:rng.randint(371001,488999)/1e6 for k in "AB"}
            assert all(x not in (.375,.4375) for x in grades.values())
            bends="B" if shape=="B" else "A"
            gold=construct(site,grades,cut,axes,bends)
            assert min(x["allowance"] for x in gold["checks"])>0
            yield dict(id=f"{shape}-{i:03d}",site=site,shape=shape,
                       reference=dict(axes=axes,grades=grades,bends=bends,cut=cut,**gold))


def audit(path):
    count=0
    high=0
    with open(path,encoding="utf8") as f:
        for s in samples():
            for name,key in [("free",None),("arm","A.arm"),
                             ("branch","A.branch" if s["shape"]=="direct" else s["shape"]+".middle"),
                             ("inlet","inlet")]:
                row=json.loads(next(f))
                assert (s["id"],name)==(row["id"],row["trial"])
                q=row["selected"]
                if not q:
                    continue
                gold=construct(s["site"],{k:q[k]["grade"] for k in "AB"},q["cut"],
                               {k:q[k]["x"] for k in "AB"},q["offsetSide"])
                assert set(gold["tubes"])==set(row["ends"])
                assert min(c["physical"] for c in gold["checks"])>=-1e-9
                ok=min(c["allowance"] for c in gold["checks"])>=-1e-9
                assert q["status"]==("fit" if ok else "reserve")
                for k,p in gold["tubes"].items():
                    assert p["size"]==row["ends"][k]["size"]
                    high=max(high,*(distance(p[j],row["ends"][k][j]) for j in ("a","z")))
                if key:
                    pin=s["reference"]["tubes"][key]
                    p=gold["tubes"][key]
                    assert p["size"]==pin["size"] and all(distance(p[j],pin[j])<1e-9 for j in ("a","z"))
                count+=1
        assert not f.read().strip()
    assert high<1e-8
    print(json.dumps(dict(replayed=count,maxEndpointError=high)))


if __name__=="__main__":
    if len(sys.argv)>=3 and sys.argv[1]=="--audit":
        audit(sys.argv[2])
    else:
        print(json.dumps(list(samples()),allow_nan=False))

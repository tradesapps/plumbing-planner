"""Check the chosen placements share an opening, shower, main and wye center."""
from gauge_replay import audit
from reverse_replay import pt
from math import dist
import sys
import json


def check(row):
    a=row["original"]
    b=row["alternative"]
    err=audit(a)
    if "bounds" in row:
        from passage_audit import audit as verify
        proof=row["bounds"]
        assert proof["source"]==row["source"] and proof["error"]==a["error"]
        for k in ("bottom","top"):
            assert proof[k]==a["observed"][k]
        assert proof["diameter"]==a["reading"]["diameter"]
        for result in proof["results"]:
            if result["why"] in ("x","z"):
                assert verify(a["route"],proof,result)
                assert not row["clear"]
    if b is None:
        assert not row["checked"] and not row["clear"]
        return err
    err=max(err,audit(b))
    p,q=a["route"],b["route"]
    assert p["r"]==q["r"] and p["low"]["wall"]==q["low"]["wall"]
    assert p["low"]["bay"]==q["low"]["bay"] and p["behind"]==q["behind"]
    assert p["settings"]["deck"]==q["settings"]["deck"]
    assert a["error"]==b["error"]
    assert a["reading"]["diameter"]==b["reading"]["diameter"]
    assert q["settings"]["source"]==row["source"]
    assert (row["clear"]>0)==(min(b["worst"]["reserve"],b["worst"]["frame"])>=0)
    err=max(err,abs(p["station"]-q["station"]))
    for end in ("bottom","top"):
        err=max(err,dist(pt(a["observed"][end]),pt(b["observed"][end])))
    assert err<1e-8,err
    return err


if __name__=="__main__":
    rows=json.load(open(sys.argv[1]) if len(sys.argv)>1 else sys.stdin)
    if isinstance(rows,dict):
        rows=[rows]
    print(len(rows),"fixed openings, maximum replay discrepancy",max(map(check,rows)))

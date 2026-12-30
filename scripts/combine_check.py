"""Walk both 2 inch branches, their common wye and the only 3 inch tie."""
import json
import sys
from collections import Counter
from math import dist
from tandem_check import origin, destination, b0, u, d, c, check, pt, along


def inspect(row):
    shared=row["combined"]
    a,b=shared["a"],shared["b"]
    assert len(shared["main"]) == 2 and "station" not in row and "cuts" not in row
    assert row["pins"]["hold"] in ("free","b")
    assert b["diagonal"] == row["pins"]["initialB"]
    errors=[]
    def walk(point,axis,pipe):
        assert pipe["length"]>=1.5-1e-9
        errors.append(dist(point,pt(pipe["a"])))
        end=along(point,axis,pipe["length"])
        errors.append(dist(end,pt(pipe["b"])))
        return end

    # From the supplied upstream end through 600, 321 and 601.
    a_join=along(walk(b0,u,b["feed"]),u,5-1.38)
    errors.append(dist(a_join,pt(a["join"])))
    b_turn=along(walk(along(a_join,u,1.38),u,b["link"]),u,1.5)
    errors.append(abs(b["link"]["length"]-1.5-shared["exposed"]))
    errors.append(dist(b_turn,pt(b["turn"])))
    b_join=along(walk(along(b_turn,d,1.5),d,b["diagonal"]),d,4.63)
    errors.append(dist(b_join,pt(b["join"])))
    left,right=shared["main"]
    errors.append(dist(along(walk(origin,u,left),u,4.12),b_join))
    errors.append(dist(walk(along(b_join,u,.88),u,right),destination))
    # From the 600 back toward the shower. Verify the *shortened* pipe.
    start=along(a_join,d,-3.63-a["diagonal"]["length"])
    errors.append(dist(along(walk(start,d,a["diagonal"]),d,3.63),a_join))
    turn=along(start,d,-1.5)
    errors.append(dist(turn,pt(a["turn"])))
    assert min(turn[2]-4,a_join[2]-6.12,b_turn[2]-4) >= 144-1e-9
    assert abs(min(turn[2]-4,a_join[2]-6.12)-144-shared["clearance"]) < 1e-8

    # Extend the centerline only as a datum for the independent upstream
    # shower checker. This constructed length is never a physical cut.
    k=row["showerCuts"]
    errors.append(abs(k["diagonal"]-a["diagonal"]["length"]))
    ray=(38-turn[0])/d[0]
    datum=along(turn,d,ray)
    station=datum[2]-72
    lengths=[k[key] for key in ("drop","arm","tail","bridge","feed")]
    lengths.extend([ray-1.5-4.63,station/c-4.12,(144-station)/c-.88,k["vent"]])
    errors.append(check(dict(row,cuts=lengths,station=station)))
    assert max(errors)<1e-8
    return max(errors)


if __name__=="__main__":
    cases=json.load(sys.stdin if len(sys.argv)==1 else open(sys.argv[1]))
    if isinstance(cases,dict):
        print("Maximum residual",inspect(cases))
    else:
        outcomes=Counter()
        err=0
        for trial in cases:
            ok=trial["packet"] is not None
            assert ok==(trial["hold"] in ("b","free") and trial["b"]>=115)
            if ok:
                err=max(err,inspect(trial["packet"]))
            outcomes[trial["why"] or "connected"]+=1
        print(outcomes,"Maximum residual",err)

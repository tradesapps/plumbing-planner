"""Check axial overlap and isolated contacts separately from strict clearance."""
from collections import Counter
from itertools import combinations
from math import hypot
import json,sys
from pathlib import Path
from freeze_returns import A, P, unit, add, dot, cross
from triple_replay import report

def check_profiles(s, centers, touch):
    target = tuple(s["end"][k] for k in "xyz")
    path = [P] + centers + [target]
    axes = [unit(add(b,a,-1)) for a,b in zip(path,path[1:])]
    start = P
    groups = []
    def cylinder(p,q,u,r):
        return [(p,u,r),(q,u,r)]
    for j,p in enumerate(centers):
        u,v = axes[j:j+2]
        seat = A[s["turns"][j]]
        groups.append(cylinder(start,add(p,u,-seat),u,1.1875))
        groups.append([(p,(0,0,0),1.5)] +
                      cylinder(p,add(p,u,-seat-.75),u,1.5) +
                      cylinder(p,add(p,v,seat+.75),v,1.5))
        start = add(p,v,seat)
    groups.append(cylinder(start,target,axes[-1],1.1875))
    def extent(group,n):
        # Use the cross product to avoid cancellation for collinear face normals.
        return max(dot(p,n)+r*(hypot(*cross(u,n)) if any(u) else 1) for p,u,r in group)
    for group in groups[1:]:
        for n,limit in [((1,0,0),43.25),((-1,0,0),-28.75),((0,1,0),-.75),((0,-1,0),12)]:
            assert extent(group,n) <= limit + 1e-9
    # For an expected contact require separation by the actual connector
    # normal. Other non-neighbors require a strictly positive distance.
    directions=axes+[unit(add(a,b)) for a,b in zip(axes,axes[1:])]
    for i,j in combinations(range(len(groups)),2):
        if j==i+1:
            continue
        def gap(n):
            return -extent(groups[i],n)-extent(groups[j],tuple(-v for v in n))
        if (i,j) in touch:
            assert abs(gap(axes[(i+1)//2])) < 1e-9
        else:
            assert max(map(gap,directions))>1e-8,(i,j)

if __name__=="__main__":
    folder=Path("tests/triple/returns")
    cases={q["id"]:q for b in "ABC" for q in json.loads((folder/f"{b}-inputs.json").read_text())}
    cuts={r["id"]:[r["x"],r["y"]] for r in map(json.loads,(folder/"marks.ndjson").read_text().splitlines())}
    expected={(r["id"],tuple(v["turns"])) for r in map(json.loads,(folder/"held.ndjson").read_text().splitlines())
              for v in r["checks"] if v["verdict"]=="open"}
    counts=Counter()
    sites=set()
    for row in map(json.loads,sys.stdin):
        key=row["id"]
        expected.remove((key,tuple(row["turns"])))
        seats=[A[t] for t in row["turns"]]
        # All terms are exact binary fractions. Each body includes its
        # axial interval to the farther of the face and the corner ball.
        gaps=[a+b+l-max(1.5,a+.75)-max(1.5,b+.75) for a,b,l in zip(seats,seats[1:],cuts[key])]
        assert gaps==row["gaps"]
        if min(gaps)<0:
            assert row["state"]=="overlap" and "build" not in row
            counts["trial overlap"]+=1
            continue
        assert min(gaps)==0 and row["state"]=="contact"
        q=cases[key]
        s=dict(q["s"],turns=row["turns"])
        assert row["build"]["cuts"][1:3]==cuts[key]
        centers=report(dict(s=s,build=row["build"]))["positions"]
        if q["gate"]:
            assert q["gate"]["left"]<=centers[1][0]<=q["gate"]["right"]
        touch={(1+2*j,3+2*j) for j,g in enumerate(gaps) if g==0}
        check_profiles(s,centers,touch)
        counts["hub contact" if 1.5 in cuts[key] else "ball contact"]+=1
        sites.add(key)
    assert not expected
    print(dict(counts),len(sites),"sites with a contact example")

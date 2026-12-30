"""Exclude fixed middle cuts by covering both signs of each cone in X.
No discrete roll marks and no discovery code enter the necessary conditions.
"""
import json,sys
from itertools import product
from pathlib import Path
from mpmath import iv
from freeze_returns import A
from pipe_room_check import N, pin

def root(q):
    return iv.sqrt(N([0,q.b]) if q.a<0 else q)

def check(site,order,left,right):
    s=site["s"]
    assert s["x"]==36 and s["source"]=="print"
    assert min(left,right)>=1.5-1e-10
    end=s["end"]
    slope=pin(end["grade"])/12
    norm=iv.sqrt(1+slope**2)
    a,b,c=[N(t)*iv.pi/180 for t in order]
    d=pin(left)+A[order[0]]+A[order[1]]
    e=pin(right)+A[order[1]]+A[order[2]]
    gate=site["gate"]
    # X movement on the first connector is d*ux. The outlet
    # has no X component so the other movement is then forced.
    dx=pin(end["x"])-36
    limits=N([pin(gate["left"]).a,pin(gate["right"]).b])-36 if gate else None
    minfall=1/iv.sqrt(N(2305))
    uy=-iv.cos(a)
    sa2,sc2=iv.sin(a)**2,iv.sin(c)**2
    cb,cc=iv.cos(b),iv.cos(c)
    z,y=pin(end["z"]),pin(end["y"])
    def rejects(ux):
        disp=d*ux
        if limits is not None and (disp<limits or disp>limits):
            return True
        vx=(dx-disp)/e
        # u on the first cone and v on the outlet cone.
        # Components of v in the outlet plane use the orthogonal
        # basis (0,-slope,1)/norm and (0,1,slope)/norm.
        uu,vv=sa2-ux**2,sc2-vx**2
        if uu<0 or vv<0:
            return True
        uzabs,r=root(uu),root(vv)
        for h in (r,-r):
            vy=(-slope*cc+h)/norm
            if -vy<minfall:
                continue
            vz=(cc+slope*h)/norm
            for uz in (uzabs,-uzabs):
                alignment=ux*vx+uy*vy+uz*vz
                if alignment<cb or alignment>cb:
                    continue
                forward=z-d*uz-e*vz
                if forward*norm < A[order[2]]+.75:
                    continue
                y1=y+slope*forward-d*uy-e*vy
                if y1 > -1.5-A[order[0]]:
                    continue
                return False
        return True
    count=0
    todo=[(-1,1)]
    while todo:
        low,high=todo.pop()
        count+=1
        if rejects(N([low,high])):
            continue
        if count>=4096 or high-low<=2**-34:
            return "open",count
        mid=(low+high)/2
        todo.extend([(low,mid),(mid,high)])
    return "excluded",count

if __name__=="__main__":
    rootdir=Path("tests/triple/returns")
    cases={q["id"]:q for batch in "ABC" for q in json.loads((rootdir/f"{batch}-inputs.json").read_text())}
    seeds={q["id"]:q["trials"][0]["build"] for batch in "ABC" for q in map(json.loads,(rootdir/f"{batch}-guided.ndjson").read_text().splitlines())}
    rows=list(map(json.loads,sys.stdin))
    assert [row["id"] for row in rows]==[k for k,v in seeds.items() if v]
    for row in rows:
        key=row["id"]
        case=cases[key]
        order=case["s"]["turns"]
        controls=[(order,*seeds[key]["cuts"][1:3])]
        for choice in ("same","other","adjacent"):
            if row[choice]:
                t=row[choice]
                controls.append((t["turns"],*t["build"]["cuts"][1:3]))
        for args in controls:
            assert check(case,*args)[0]=="open",(key,args)
        outcomes=[]
        if not row["same"] and not row["other"]:
            for turns in product(sorted(A),repeat=3):
                verdict,n=check(case,turns,row["x"],row["y"])
                outcomes.append(dict(turns=turns,verdict=verdict,boxes=n))
        print(json.dumps(dict(id=key,controls=len(controls),checks=outcomes),separators=(",",":")),flush=True)

"""Reconstruct each 4-elbow plan independently from the roll and cut list."""
import json, sys
from itertools import combinations,product
from math import sin,cos,radians,hypot,sqrt,dist
from mpmath import iv
from freeze_returns import add,dot,unit,P,D

A={22.5:.69,45:1.5,60:1.31}
cases={q["id"]:q for q in json.load(open("tests/triple/returns/B-inputs.json"))}

def check(row):
    q=cases[row["id"]]
    assert len(row["s"]["turns"])==4
    return replay_chain(row,q,"family",A)

def replay_chain(row,q,source,stops,planes=None):
    s=row["s"]
    turns=s["turns"]
    assert s==q["s"]|{"turns":turns,"source":source}
    assert all(x in A for x in turns)
    if "gate" in row:assert q["gate"]==row["gate"]
    cuts,rolls=row["build"]["cuts"],row["build"]["rolls"]
    assert len(turns)==len(rolls)==len(cuts)-1 and len(turns) in (3,4)
    assert min(cuts[1:-1])>=1.5+row.get("minimumExposed",.25) and cuts[0]>=1.5 and cuts[-1]>=.75
    p,f,r,n=P,D,(0,0,1),(-1,0,0)
    centers=[]
    axes=[D]
    bodies=[]
    frame=[]
    def angle(x,y,t):return add(tuple(cos(t)*k for k in x),y,sin(t))
    def hull(point,u,radius):
        a,b=(radius*sqrt(max(0,1-t*t)) for t in u[:2])
        frame.extend([point[0]-28.75-a,43.25-point[0]-a,-.75-point[1]-b,point[1]+12-b])
        return point,u,radius
    for i in range(len(cuts)):
        end=add(p,f,cuts[i])
        bodies.append([(p,f,1.1875),(end,f,1.1875)])
        if i:
            hull(p,f,1.1875)
            hull(end,f,1.1875)
        if i==len(turns):break
        c=add(end,f,stops[turns[i]])
        centers.append(c)
        h=hull(add(end,f,-.75),f,1.5)
        roll,bend=map(radians,(rolls[i],turns[i]))
        r,n=angle(r,n,roll),angle(n,r,-roll)
        f,r=angle(f,r,bend),angle(r,f,-bend)
        axes.append(f)
        p=add(c,f,stops[turns[i]])
        bodies.append([h,hull(c,(0,0,0),1.5),hull(add(p,f,.75),f,1.5)])
    T=s["end"]
    assert dist(end,tuple(T[k] for k in "xyz"))<1e-8
    assert dist(f,unit((0,-T["grade"],12)))<1e-9
    assert all(-u[1]*48>=hypot(u[0],u[2])-1e-10 for u in axes)
    if q["gate"]:assert q["gate"]["left"]<=centers[1][0]<=q["gate"]["right"]
    def high(piece,direction):
        return max(dot(point,direction)+radius*sqrt(max(0,1-dot(direction,u)**2)) for point,u,radius in piece)
    if planes is not None:
        expected={(i,j) for i,j in combinations(range(len(bodies)),2) if j>i+1}
        for plane in planes:
            i,j=plane["i"],plane["j"]
            expected.remove((i,j))
            v=unit(plane["n"])
            gap=-high(bodies[i],v)-high(bodies[j],tuple(-k for k in v))
            assert gap>1e-8,(q["id"],i,j,gap)
        assert not expected
    directions=axes+[unit(add(x,y)) for x,y in combinations(axes,2)]
    clearance=min(max(-high(bodies[i],v)-high(bodies[j],tuple(-k for k in v)) for v in directions)
                  for i,j in combinations(range(len(bodies)),2) if j>i+1)
    assert clearance>0 and min(frame)>0
    return centers[1][0],min(frame),clearance

def depth(row):
    terminal=cases[row["id"]]["s"]["end"]
    assert terminal["grade"]==.25
    iv.dps=27
    n=iv.mpf
    degrees=iv.pi/180
    stops={t:n(str(v)) for t,v in A.items()}
    def excess(a):
        if a>=90:return n(0)
        return iv.cos(a*degrees)-iv.sin(a*degrees)/48
    table=[]
    for a,b in product(A,repeat=2):
        y=stops[a]+n("1.5")+n(terminal["z"])/48
        y+=excess(a)*(stops[a]+stops[b]+n("1.75"))
        if a+b<90:
            assert a+b<=82.5 and iv.cos((a+b)*degrees)>1/iv.sqrt(n(2305))
            y+=min(excess(a+b)*(stops[b]+stops[t]+n("1.75")) for t in A)
        table.append(y+n(terminal["y"]))
    smallest=min(table)
    assert smallest>n(".02872311")
    assert 0<row["least"]["short"]<=smallest
    return str(smallest)

if __name__=="__main__":
    if len(sys.argv)>1:print(check(json.load(open(sys.argv[1]))))
    else:
        lines={r["id"]:r for r in map(json.loads,sys.stdin)}
        print("B05",depth(lines["B05"]))
        for k in ["B26","B29"]:print(k,check(lines[k]))

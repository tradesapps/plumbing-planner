"""A05 from the outlet, with the turn circle subdivided in angular units."""
from mpmath import iv
from triple_replay import report
from freeze_returns import profile,P,A,add,unit
import sys,json
iv.dps=25
N=iv.mpf
def pin(x):
    return N(x)+N(["-1e-12","1e-12"])
def nonnegative(x):
    return x if x.a>=0 else N([0,x.b])
def blocked(theta,end):
    # Last tilted ray v lies on the 45 degree cone of the receiving axis.
    # The first intermediate ray drops at 30 degrees. A 22.5 turn leaves
    # v at least 7.5 degrees below horizontal, so cos(theta) must be positive.
    c=iv.sqrt(N(".5"))
    g=N(1)/24
    w=iv.sqrt(1+g*g)
    vx=c*iv.sin(theta)
    vy=-c*(g+iv.cos(theta))/w
    vz=c*(1-g*iv.cos(theta))/w
    if -vy<iv.sin(iv.pi/24):return True
    h2=1-vy**2
    assert h2>0
    # Solve ux vx + uz vz = cos(22.5)+vy/2 and ux²+uz² = 3/4.
    along=iv.cos(iv.pi/8)+vy/2
    rad=N(".75")*h2-along**2
    if rad<0:return True
    root=iv.sqrt(nonnegative(rad))
    delta=pin(end["x"])-36
    available=-pin(end["y"])-pin(end["z"])*g-N("2.75")
    for sign in (-1,1):
        ux=(along*vx+sign*root*vz)/h2
        uz=(along*vz-sign*root*vx)/h2
        dy=N(".5")-g*uz
        ey=-vy-g*vz
        if not (dy>0 and ey>0):return False
        # Even ignoring the maximum distance to the terminal, all spare
        # drop spent on either one leg gives a bound on reachable X.
        slack=available-N("3.5")*dy-N("3.75")*ey
        if slack<0:continue
        start=N("3.5")*ux+N("3.75")*vx
        extreme=[start,start+nonnegative(slack)*ux/dy,start+nonnegative(slack)*vx/ey]
        if all(x<delta for x in extreme) or all(x>delta for x in extreme):continue
        return False
    return True

def check_end(end):
    todo=[(-1,1)]
    count=0
    while todo:
        a,b=todo.pop()
        count+=1
        if blocked(N([a,b])*iv.pi/2,end): continue
        assert b-a>1e-10 and count<10000,(a,b)
        m=(a+b)/2
        todo.extend([(a,m),(m,b)])
    return count
data=json.load(sys.stdin)
for r in data["probes"]:
    s=r["s"]
    if r["extra"]<=.325:
        assert r["status"]=="excluded"
        print(r["extra"],check_end(s["end"]),"angular intervals, excluded")
    else:
        q=report(r)
        centers=q["positions"]
        target=tuple(s["end"][k] for k in "xyz")
        path=[P]+centers+[target]
        axes=[unit(add(b,a,-1)) for a,b in zip(path,path[1:])]
        clearance=profile(centers,axes,[A[k] for k in s["turns"]],target)
        assert clearance and r["status"]=="witness"
        print(r["extra"],"verified clearance",clearance)
cases={q["id"]:q for name in "AB" for q in json.load(open("tests/triple/returns/"+name+"-inputs.json"))}
assert len(cases)==len(data["results"])==88
for item in data["results"]:
    q=cases.pop(item["id"])
    if q["group"]=="shallow":
        assert item["status"]=="excluded"
    else:
        assert item["status"]=="witness"
        pos=report({**item,"s":q["s"]})["positions"][1][0]
        if q["gate"]:assert q["gate"]["left"]<=pos<=q["gate"]["right"]
print("88 controls retained")

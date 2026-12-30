"""Independent interval subdivision via angle addition, with mpmath 1.3."""
import sys,json
from mpmath import iv
from head_replay import pt,radial
from cross_b_check import inspect
iv.dps=24
N=iv.mpf
# Fixed synthetic measurements. Pad the supplied decimal coordinates.
def pin(x):
    return N(x)+N(['-1e-12','1e-12'])
holes=[(-4.75,30.903331094871152,1.456463166621033),
       (11.25,31.236734377126886,1.7842631329719725),
       (27.25,31.57013765938262,2.112063099322912)]
start=(-16.970888731445122,24.75,2.1897610220809973)
x,y,z=map(pin,start)
pitch=iv.atan2(1,48)
incline=iv.pi/4
c=iv.cos(incline)
co=(1-iv.sin(pitch))/iv.cos(pitch)
bank=iv.atan2(iv.sqrt(1-co**2),co)
X=36-x
Z=N('1.53125')-z
bearing=iv.atan2(Z,X)
def lost(lo,hi,full,depth,radius=0,extra_od=None):
    length=N([lo,hi])+N('2.26')
    lateral=(length+N('5.32'))*c*iv.sin(bank)
    angle=bearing+iv.atan2(lateral,iv.sqrt(X**2+Z**2-lateral**2))
    mid=angle-bank
    cx=x+length*c*iv.cos(mid)
    cy=y+N('1.13')+length*c
    cz=z+length*c*iv.sin(mid)
    dz=iv.tan(angle)
    dy=iv.tan(pitch)/iv.cos(angle)
    assert 0<dz<N('.03') and cx+N('1.13')<11 and 36-N('5.32')-N('1.13')>27.5
    reach=N('2.1375')/iv.cos(angle)
    assert 0<cz+(N('13.5')-cx)*dz and cz+(25-cx)*dz<N('3.5')
    if cz+(25-cx)*dz+depth-N('1.5')<reach:
        return True
    # The tilted ellipse contains a circle. A normal along the offset
    # strengthens this test, while still giving a lower bound.
    r=N('1.0125' if full else '.95') if extra_od is None else N('.95')+N(extra_od)/2
    for hx,hy,hz in holes:
        for side in (-.75,.75):
            u=cy+(hx+side-cx)*dy-pin(hy)
            v=cz+(hx+side-cx)*dz-pin(hz)
            d=iv.sqrt(u**2+v**2)
            if d>0 and d+r*iv.sqrt(1+((u*dy+v*dz)/d)**2)>N('1.0625')-radius:
                return True
    return False
if __name__=="__main__":
    boxes=positive=negative=0
    for row in map(json.loads,sys.stdin):
        full=row["full"]
        extra=row["extra"]
        p=row["packet"]
        if p:
            assert row["status"]=="found" and inspect(p,p["crossingB"]["vent"])<1e-8
            assert pt(p["upper"]["fixed"][1])==start
            a,b=map(pt,p["crossingB"]["vent"])
            axis=tuple((j-i)/p["upper"]["run"] for i,j in zip(a,b))
            assert max(radial((h+s,k,l),a,axis,2.025 if full else 1.9)
                for h,k,l in holes for s in [-.75,.75])<1.0625
            positive+=1
            continue
        assert row["status"]=="excluded"
        todo=[(4.375,4.875)]
        while todo:
            a,b=todo.pop()
            boxes+=1
            if lost(a,b,full,pin(extra)):
                continue
            assert b-a>1e-9 and boxes<10000
            m=(a+b)/2
            todo.extend([(a,m),(m,b)])
        negative+=1
    assert positive+negative==20 and negative and positive
    print(positive,"replays",negative,"exclusions",boxes,"independent boxes")

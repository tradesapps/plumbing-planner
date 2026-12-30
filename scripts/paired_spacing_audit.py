"""Independent angular interval check of three spacing exclusions, mpmath 1.3."""
from functools import lru_cache
import json
import sys
from mpmath import iv as v

v.dps=35
num=v.mpf
zero=num(0)
down=v.atan2(1,32)
main=v.sqrt(2305)/48
min_grade=576*v.sqrt(2)/(2305-v.sqrt(2))


@lru_cache(maxsize=None)
def movements(n, i):
    # This calculation uses the bearing of the outer leg and a spherical
    # angle change, unlike the Cartesian construction in the viewer.
    grade=num([n+i,n+i+1])/(4*n)
    if grade.b<min_grade.a:
        return None
    g=grade/12
    ratio=v.sqrt(2305/(2303+192*g-2303*g*g))
    vz=1/v.sqrt(1+ratio**2*(1+g**2))
    sin_elevation=g*ratio*vz
    cos_elevation=v.sqrt(1-sin_elevation**2)
    cs=(v.sqrt(num("0.5"))-sin_elevation*v.sin(down))/(cos_elevation*v.cos(down))
    angle=v.atan2(1,ratio)+v.atan2(v.sqrt(1-cs**2),cs)
    wx=v.cos(down)*v.cos(angle)
    wz=v.cos(down)*v.sin(angle)
    # Offset wye x is affine in M at each grade, so it suffices to
    # bound both ends and take the hull, including the straight case.
    last=(16-num("13.875")*vz)/wz
    return g,ratio,wx,wz,last


def span(x,diameter,mode,n,jog):
    left,right=None,None
    for i in range(n):
        w=movements(n,i)
        if w is None:
            continue
        g,ratio,wx,wz,last=w
        od=num("2.375" if mode=="physical" else "2.5")
        spare=(num(diameter)-od*v.sqrt(1+g*g))/2-num("1.125")*g
        if spare.b<0:
            continue
        station=num(x)
        if mode!="centered":
            station+=num([-spare.b,spare.b])
        for length in ([num("4.5"),last] if jog else [zero]):
            advance=ratio*(16-length*wz)
            fall=g*advance+length*v.sin(down)
            point=main*(station+advance+length*wx+g*(fall-num("5.375")))/(1+g/48)
            left=point.a if left is None else min(left,point.a)
            right=point.b if right is None else max(right,point.b)
    return left,right


def bound(site,mode,n):
    b=span(site['B']['x'],site['B']['diameter'],mode,n,False)
    bounds=[]
    for jog in [False,True]:
        a=span(site['A']['x'],site['A']['diameter'],mode,n,jog)
        if None in (*a,*b):
            bounds.append(None)
            continue
        upper=max((a[1]-b[0]).b,(b[1]-a[0]).b)
        # Convert the outward endpoint to integer millionths, rounding up.
        tick=int(float(upper)*1e6)
        while num(tick)/1000000 <= upper:
            tick+=1
        bounds.append(tick)
    return bounds


if __name__=="__main__":
    cases=[("26.71875","centered"),("26.5625","reserve"),("26.375","physical")]
    n=int(sys.argv[1]) if len(sys.argv)>1 else 128
    for center,mode in cases:
        site={"A":{"x":"25","diameter":"2.75"},"B":{"x":center,"diameter":"2.75"}}
        limits=bound(site,mode,n)
        assert all(x is not None and x<8000000 for x in limits)
        print(json.dumps(dict(site=site,n=n,mode=mode,upper_micros=limits)))

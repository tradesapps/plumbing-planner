"""Independently check continuous exclusions by backtracking from the main."""
import json
import sys
from collections import Counter
from mpmath import iv
from roll_audit import I


def audit(data,row,result):
    # Work from elevation against a virtual tie at the main datum.
    a,r=data["settings"],data["r"]
    p,m=r["section"],r["main"]
    assert p["grade"]==a["pitch"]==.25 and m["sign"]==1
    hand=1 if m["x"]>p["extent"]["shower"] else -1
    source=row["source"]
    inset=I(11)/16 if source=="print" else I(.69)
    reach=I(6.59375) if source=="print" else I(6.81)
    g=I(1)/48
    c=1/iv.sqrt(1+g*g)
    s=g*c
    cy=-g*g
    sy=iv.sqrt(1-cy*cy)
    dx,dz=2*hand*cy*sy,2*cy*cy-1
    bis=iv.sqrt((1+1/iv.sqrt(2))/2)/(1+c)
    lat=-a["side"]*iv.sqrt(1-2*(1+c)*bis*bis)
    def shoulder(p,heading,across):
        return I(p)+(inset+1.5)*(lat*across-s*heading*bis)+(s+c*reach)*heading
    X=shoulder(p["extent"]["shower"],dx,hand*dz)
    Z=shoulder(r["fixtureZ"],dz,-hand*dx)
    cos45=(1/iv.sqrt(2)-s*s)/(c*c)
    sin45=iv.sqrt(1-cos45*cos45)
    size=result["size"]
    tail=I(size["tail"])
    span=I(size["span"])
    height=(I(a["deck"])+I(data["low"]["bay"]["plate"]))/2
    def depth(l,b,k):
        length=b+I(1.9375)+I(3.25)
        x=X+(l+length)*c*dx+k*c*hand*sy
        z=Z+(l+length)*c*dz+k*c*cy
        diagonal=(I(m["x"])-x)*hand/sin45
        straight=I(m["z"])-z-diagonal*cos45
        return I(m["depth"])-(straight+diagonal)/48-s*(length+k)
    base=depth(0,0,0)
    # Differentiate by three independent advances of a unit cut.
    rate=depth(1,0,0)-base
    d=base+(depth(0,1,0)-base)*tail+(depth(0,0,1)-base)*span
    radius=I(row["diameter"])/2
    pipe=I("0.95") if result["test"]=="pipe" else I("1.0125")
    pad=I([-row["error"],row["error"]])
    def coordinate(k):
        lo,hi=I(row["bottom"][k]),I(row["top"][k])
        slope=(hi-lo)/(2*height)
        return (hi+lo)/2+pad,slope,radius*iv.sqrt(1+slope**2)
    axes=list(map(coordinate,"xz"))
    radii=[(w-pipe).b for _,_,w in axes]
    def empty():
        return any(v<0 for v in radii)
    for _ in range(32):
        if empty():
            return True
        x,z=[t[0]+I([-r,r]) for t,r in zip(axes,radii)]
        # Increasing arm by one inch gives a known dot-product change.
        def miss(l):
            return (x-X-c*dx*l)*dx+(z-Z-c*dz*l)*dz-g*(height+d+l*rate)
        arm=miss(0)/(c+g*rate)
        rise=height+d+rate*arm
        assert rise>0
        for j,(p0,start,sign) in enumerate(((x,X,dx),(z,Z,dz))):
            slope=(p0-start-c*sign*arm)/rise
            _,bore,width=axes[j]
            # Only the closest slope in this interval can minimize
            # each projected width and the change across the slab.
            gap=width-pipe*iv.sqrt(1+slope**2)-height*abs(bore-slope)
            radii[j]=min(radii[j],gap.b)
    return empty()


if __name__=="__main__":
    doc=json.load(sys.stdin)
    totals=Counter()
    for row in doc["rows"]:
        for result in row["results"]:
            if result["why"] in ("x","z"):
                assert audit(doc,row,result),row
                totals[result["test"]]+=1
            else:
                totals["unresolved"]+=1
    print(len(doc["rows"]),"layouts and reading bounds",totals)

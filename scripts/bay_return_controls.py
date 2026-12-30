"""Construct level-plan headings by solving two dot products numerically.
Forward-build through a joist group, long turn, elbow and reducing wye.
Only the section is for discovery. Hidden dimensions go to independent replay.
All values are in inches. No collision or code claims for these centerlines.
"""
import json
import math
import random


def dot(a, b):
    return sum(x*y for x,y in zip(a,b))


def unit(yaw,grade):
    pitch=math.atan(grade)
    return math.cos(pitch)*math.sin(yaw),math.sin(pitch),math.cos(pitch)*math.cos(yaw)


def heading(target, grade):
    lo,hi=0.,math.pi
    for _ in range(72):
        middle=(lo+hi)/2
        if dot(unit(middle,grade),unit(0,grade))>target:
            lo=middle
        else:
            hi=middle
    return (lo+hi)/2


def along(start,axis,length):
    return [x+a*length for x,a in zip(start,axis)]


def fixtures(seed=602405, count=256):
    rand=random.Random(seed)
    for case in range(count):
        grade=rand.choice([.25,.375,.5])
        g=grade/12
        source="print" if case%2 else "table"
        c=4.65625 if source=="print" else 4.63
        side=1 if case%4<2 else -1
        sign=rand.choice([-1,1])
        hand=rand.choice([-1,1])
        x=hand*32
        length=rand.uniform(1.51,4.5)
        u=unit(heading(0,g),g)
        m=unit(0,g)
        b=unit(-side*heading(math.sqrt(.5),g),g)
        # From the last member's center to the long turn. Both inlet and
        # outlet sockets are kept beyond the exit face in projection.
        d=rand.uniform(6.,11.)
        if side==1:
            d=(length+1.5+c)*abs(b[0])+rand.uniform(3.5,6.0)
        entry=[0.,rand.uniform(3.5,5.5),0.]
        first=along(entry,u,d)
        second=along(first,m,rand.uniform(60.,112.))
        wye=along(second,b,length+1.5+c)
        tip=rand.uniform(10.,40.)
        start=along(wye,m,-tip/m[2])
        boreZ=160. if sign<0 else 25.
        assert abs(32*u[2]/u[0])<.06
        gates=[]
        for i in range(3):
            h=along(entry,u,16*(i-2)/u[0])
            # 2 3/4 inch bore leaves clearance for the slightly skew pipe.
            gates.append(dict(index=i+1,x=hand*i*16,depth=h[1]+rand.uniform(-.03,.03),diameter=2.75))
        mainX=x+hand*wye[0]
        r=dict(section=dict(source="control",grade=grade,width=1.5,joistDepth=9.25,gates=gates,
                            extent=dict(shower=-hand*10,main=mainX),limits=dict(newBores=False,smallBends=True)),
               main=dict(x=mainX,z=boreZ+sign*start[2],sign=sign,length=60,depth=start[1]),
               boresZ=boreZ,extent=192)
        yield dict(site=r,source=source,hidden=dict(side=side,cut=length,station=tip,depth=entry[1]))


if __name__=="__main__":
    print(json.dumps(list(fixtures()),separators=(",",":")))

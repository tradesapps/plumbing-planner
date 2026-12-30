"""External positive controls. Use local frames, no reference to the inverse solver."""
from itertools import product
from math import cos, sin, radians, atan2, hypot, acos, pi
from pathlib import Path
import json
from random import Random

rng=Random(703003)
bends={22.5:.5,45:1.5,60:1.25}
def two(a,u,b,v):
    return tuple(a*x+b*y for x,y in zip(u,v))
def bend(frame,angle,roll):
    f,r,n=frame
    t=radians(angle)
    right=two(cos(roll),r,sin(roll),n)
    normal=two(-sin(roll),r,cos(roll),n)
    return two(cos(t),f,sin(t),right),two(-sin(t),f,cos(t),right),normal

def witness(seq,i):
    for attempt in range(1000):
        grade=rng.choice([.25,.375,.5])
        g=grade/12
        at=(36.,rng.uniform(-3.375,-3.125),0.)
        frame=((0.,-1.,0.),(0.,0.,1.),(-1.,0.,0.))
        cuts=[3.9375-at[1]-bends[seq[0]]]
        rolls=[0]
        for k,angle in enumerate(seq[:-1]):
            if k: rolls.append(rng.uniform(-pi,pi))
            frame=bend(frame,angle,rolls[k])
            if frame[0][1]>-1/hypot(1,48): break
            L=rng.uniform(1.62,2.04)
            cuts.append(L)
            at=two(1,at,L+bends[angle]+bends[seq[k+1]],frame[0])
        else:
            f,r,n=frame
            alpha=radians(seq[-1])
            arg=(-g/hypot(1,g)-cos(alpha)*f[1])/(sin(alpha)*hypot(r[1],n[1]))
            if abs(arg)>=1:continue
            roll=atan2(n[1],r[1])+(-1 if i%2 else 1)*acos(arg)
            end=bend(frame,seq[-1],roll)[0]
            rolls.append(roll)
            L=rng.uniform(18,28)
            cuts.append(L)
            dest=two(1,at,L+bends[seq[-1]],end)
            yaw=-atan2(end[0],end[2])
            x=36+(dest[0]-36)*cos(yaw)+dest[2]*sin(yaw)
            z=dest[2]*cos(yaw)-(dest[0]-36)*sin(yaw)
            rolls[0]=-yaw
            if abs(x-36)>4 or dest[1]<-10.65:continue
            return dict(seq=seq,terminal=dict(x=x,y=dest[1],z=z,grade=grade),cuts=cuts,rolls=[q*180/pi for q in rolls])
    raise ValueError(seq)

if __name__=="__main__":
    output=[witness(seq,i) for n in (2,3) for seq in product(bends,repeat=n) if sum(seq)>=90 for i in range(4)]
    print(len(output),"positive checks from",len(set(x["seq"] for x in output)),"orders")
    dest=Path(__file__).resolve().parents[1]/"tests/triple/coverage.json"
    dest.write_text("[\n"+",\n".join(json.dumps(r) for r in output)+"\n]\n")

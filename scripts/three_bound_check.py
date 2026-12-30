"""Catalog B wall. Independent pitch and bearing interval calculation (mpmath 1.3)."""
from itertools import product
import sys
from mpmath import iv

iv.dps=24
m=iv.mpf
g=m(1)/48
pitch=iv.atan2(1,48)
# All lengths are exact sixteenths, negative for spigot.
stock=[(60,20,20),(45,24,24),(22.5,8,8),
       (60,21,-35),(45,23.5,-34),(22.5,11,-24)]
stock.extend((angle,b,a) for angle,a,b in stock[3:])
expanded="--quarters" in sys.argv
if expanded:
    stock.extend([(90,36,36),(90,37,-51),(90,-51,37),(90,52,52)])
def length(a,b):
    return (abs(a)+abs(b)+(24 if min(a,b)>0 else 0))/16

def acos(x):
    if x.a>1 or x.b<-1:
        return None
    k=m([max(-1,x.a),min(1,x.b)])
    return iv.atan2(iv.sqrt(1-k**2),k)


def check(order,room,offsets=(.375,.375)):
    if len(order)==1 or order[0][0]==90:
        return True
    A,B=order[:2]
    C=order[2] if len(order)==3 else None
    az=lambda p:iv.pi*p[0]/180
    v,h=iv.cos(az(A)),iv.sin(az(A))
    d=length(A[2],B[1])
    e=length(B[2],C[1]) if C else 0
    depth=room-A[1]/16
    # Every remaining straight is downhill. Pitch of leg two is between
    # minimum grade and vertical. Do not cut away the vertical end case.
    todo=[(pitch,iv.pi/2 if C else pitch,0)]
    while todo:
        a,b,level=todo.pop()
        t=m([a.a,b.b])
        y,r=iv.sin(t),iv.cos(t)
        if d*(v-g*h)+e*(y-g*r)>depth:
            continue
        if r.a<=0:
            assert level<12,order
        else:
            # Relative plan bearings from spherical law of cosines.
            bearing=acos((iv.cos(az(C))-iv.sin(pitch)*y)/(iv.cos(pitch)*r)) if C else m(0)
            relative=acos((iv.cos(az(B))-y*v)/(r*h))
            if bearing is None or relative is None:
                continue
            possible=False
            for first in [bearing+relative,bearing-relative]:
                x1,x2=h*iv.sin(first),r*iv.sin(bearing)
                burn1,burn2=v-g*h*iv.cos(first),y-g*r*iv.cos(bearing)
                left=depth-d*burn1-e*burn2
                if left.b<0:
                    continue
                base=d*x1+e*x2
                # Project each inch of leftover fall to the best lateral
                # return, accounting only for variable hub-hub spacings.
                rates=[m(0)]
                if min(A[2],B[1])>0:
                    rates.append(x1/burn1)
                if C and min(B[2],C[1])>0:
                    if burn2.a<=0:
                        possible=True
                        break
                    rates.append(x2/burn2)
                where=base+m([0,left.b])*m([min(x.a for x in rates),max(x.b for x in rates)])
                lo,hi=offsets
                if (where.a<=hi and where.b>=lo) or (where.a<=-lo and where.b>=-hi):
                    possible=True
                    break
            if not possible:
                continue
        if not C or level>=32:
            return False
        mid=(a+b)/2
        todo.extend([(a,mid,level+1),(mid,b,level+1)])
    return True

if __name__=="__main__":
    for delta in ("0",".00944",".00945"):
        room=m("5.379156996358521")+m(delta)-1.5-g*46.25
        pending=[]
        tested=0
        for n in (1,2,3):
            for seq in product(stock,repeat=n):
                if min(seq[0][1],seq[-1][2])<0 or any(max(a[2],b[1])<0 for a,b in zip(seq,seq[1:])):
                    continue
                tested+=1
                if not check(seq,room):
                    pending.append(seq)
        print(delta,tested,"orders, unresolved",pending)
        assert tested==(835 if expanded else 246)
        assert pending==([] if delta!=".00945" else [(stock[0],stock[6],stock[2])])

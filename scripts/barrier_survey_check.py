"""Look for a contradiction in realized readings via reflections in the two end planes."""
import json
import sys
from math import hypot
from itertools import product

rows=json.load(sys.stdin)
n=blocked=0
s=hypot(1,1/48)
for u in rows:
    blocked+=u["closed"]
    for i,j,k in product([-1,-.25,0,.5,1],repeat=3):
        mark=u["station"]+.25*i
        tail=144-(u["station"] if u["directTail"] else mark)+.25*j
        shift=u["lift"]*(1+k)/2
        assert u["tailMin"]<=tail<=u["tailMax"]
        maxZ=72+mark-8/s
        far=72+mark+(tail if u["mainOccupied"] else 0)
        dx=38-3.6201797555776114
        budget=(5.25+(maxZ-72)/48-6.453245661214985+shift)*48
        if u["earlier"]=="grade":
            assert budget<hypot(dx,maxZ-144)
        elif u["earlier"]=="barrier":
            assert budget<min(hypot(dx,2*z-maxZ-144) for z in (48,far))
            assert shift+.296754338785016<1
        if u["later"]=="spacing":
            assert tail*s<10.38
        n+=1
print(len(rows),"survey boxes",blocked,"closed",n,"realizations checked")

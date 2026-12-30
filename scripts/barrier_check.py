"""Independent necessary-test check by reflecting the destination across trial limits."""
from collections import Counter
from decimal import Decimal as D, getcontext
import json
import sys

getcontext().prec = 48
r = json.load(sys.stdin, parse_float=D, parse_int=D)
scale = (1 + (D(1)/48)**2).sqrt()
counts=Counter()
for case in r:
    b=case["station"]
    a=case["anchor"]
    v=case["bounds"]
    # Deck-exit depth reconstructed with the control's far sweep tangent.
    start=D("3.3645721281047636") + (144+D("4.256329589290597"))/48 - case["shallower"]
    x=38-D("3.6201797555776114")
    latest=72+b-8/scale
    dz=latest-144
    budget=48*(D("5.25")+(latest-72)/48-start)
    headroom=D("3.75")-min(start-3,D("4.629156996358521")-1)
    assert a["depth"]>=start-D("1e-12") and v["depthSpread"]>=headroom-D("1e-12")
    # For every possible touch of the far dividing line, the reflected
    # end gives the same length for the part after first contact.
    def reach(z):
        shifted=2*z-latest
        return (x*x+(shifted-144)**2).sqrt()<=budget
    if (x*x+dz*dz).sqrt()>budget:
        before="grade"
    else:
        lo,hi=latest,latest+200
        for _ in range(76):
            v0=(lo+hi)/2
            if reach(v0):
                lo=v0
            else:
                hi=v0
        assert v["extra"]>=lo-latest-D("1e-10") and v["extra"]<hi-latest+D("1e-6")
        before="open" if reach(72+b) or reach(48) or headroom>=case["keepOut"] else "barrier"
    after="spacing" if ((144-b)*scale-5-3-D("2.38"))<0 else "open"
    assert before==case["before"] and after==case["after"]
    assert case["closed"]==(before!="open" and after!="open")
    counts[(before,after)]+=1
print(len(r),"checked",counts)

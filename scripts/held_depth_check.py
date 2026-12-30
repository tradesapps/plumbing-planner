"""Independent high-precision check of pinned depth and range obstacles."""
import json,sys
from mpmath import mp
from itertools import product
mp.dps=60
def read(s):return json.loads(s,parse_float=mp.mpf)
rows={r["id"]:r for n in "AB" for r in read(open("tests/triple/returns/"+n+"-inputs.json").read()) if r["group"]!="shallow" and r["id"]!="B05"}
prev={r["id"]:r for r in map(read,open(sys.argv[1]))}
F={60:mp.mpf("1.31"),45:mp.mpf("1.5"),22.5:mp.mpf(".69")}
tests=0
r=mp.mpf(1)/16
for item in map(read,sys.stdin):
    key=item["id"]
    s=rows.pop(key)
    t=s["s"]["end"]
    p=item["held"]
    out=item["result"]
    assert p==prev[key]["original"]
    deficit={}
    for a,b in product(F,repeat=2):
        y0=s['s']['startY']-p-F[a]
        total=y0-t['y']-r-(t["z"]+r)/48
        for bend,length in [(a,F[a]+F[b]+1.75),(a+b,F[b]+min(F.values())+1.75)]:
            tilt=mp.radians(bend)
            if mp.cos(tilt)>t["grade"]/mp.hypot(12,t["grade"]):
                total-=length*(mp.cos(tilt)-mp.sin(tilt)/48)
        deficit[a,b]=-total
        tests+=1
    assert len(out['rows'])==9
    for d in out['rows']:
        assert abs(deficit[d['a'],d['b']]-d["short"])<1e-8
    if key=="A17":
        assert [pair for pair,val in deficit.items() if val<0]==[(60,60)]
        assert t['grade']==.25
        left,right=sorted(map(abs,[s["gate"][k]-36 for k in ("left","right")]))
        # Optimize the first spacing directly. The derivative of
        # d/2 - sqrt(3d²/4 - x²)/48 is positive on this interval.
        d=mp.mpf("4.37")
        assert (mp.mpf(".75")*d/mp.sqrt(.75*d*d-right*right))<24
        high=mp.mpf("3.9375")-p-F[60]-t["y"]-r
        low=high+2*r
        h=high-(t["z"]+r)/48
        l=low-(t["z"]-r)/48
        available=h-d/2+mp.sqrt(.75*d*d-left*left)/48
        later=(low-d/2)*mp.sqrt(2305)
        factor=max(later/mp.mpf("3.75"),(later-mp.mpf("3.75"))/mp.mpf("3.13"))
        required=l-h*right/left
        report=out["excess"]
        assert required>(factor-1)*available and out["status"]=="range"
        assert available<=report["spare"] and abs(required-report["needed"])<1e-8
        assert report["needed"]>report["available"]>=(factor-1)*available
        assert not item["trial"]["tried"]
        print(key,"required / possible rise in residual drop",float(required),float((factor-1)*available))
    else:assert out["status"]=="open"
    if key=="B26":
        assert item["trial"]["tried"]>100000 and not item["trial"]["found"]
        print(key,"open",item["trial"])
assert not rows
print(tests,"depth checks")

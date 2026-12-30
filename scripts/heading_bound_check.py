"""Independent A17 reading check in degrees with arbitrary precision."""
import json,sys
from mpmath import mp
mp.dps=70
def read(t):return json.loads(t,parse_float=mp.mpf)
r=read(sys.stdin.read())
q=next(q for q in read(open("tests/triple/returns/A-inputs.json").read()) if q["id"]==r["id"])
s=q["s"]
target=s["end"]
pin=next(read(line)["original"] for line in open(sys.argv[1]) if read(line)["id"]==r["id"])
assert pin==r["pin"] and target["grade"]==.25
m,n=sorted(36-v for v in q["gate"].values())
assert 0<m<n
down=s["startY"]-pin-mp.mpf("1.31")-target["y"]-mp.mpf(1)/16
cost=down-(target["z"]+mp.mpf(1)/16)/48
short=mp.mpf("4.37")
assert 0<cost<short/2
def radius(d):return mp.sqrt(3*d*d/4-m*m)
# Increasing over the entire allowed region, so bracket the last admissible length.
assert mp.mpf(".75")*short/radius(short)<24
lo,hi=short,2*down
for _ in range(160):
    x=(lo+hi)/2
    if x/2-radius(x)/48<=cost:lo=x
    else:hi=x
assert hi/2-radius(hi)/48>cost
alpha=mp.degrees(mp.asin(m/(hi*mp.sqrt(.75))))
beta=mp.degrees(mp.asin(n/(short*mp.sqrt(.75))))
spare=cost-short/2+radius(short)/48
a=1/mp.sqrt(2305)
b=1/mp.mpf(48)+spare/mp.mpf("3.13")
def yaw(theta,u,v):
    return mp.degrees(mp.acos((mp.cos(mp.radians(theta))-u*v)/mp.sqrt((1-u*u)*(1-v*v))))
first=[yaw(60,mp.mpf(".5"),j) for j in (a,b)]
# cos of projected turn decreases with v here, derivative sign v*cos(theta)-u.
assert b/2<.5 and beta+max(first)<180
assert mp.cos(mp.radians(alpha+min(first)))<48*(a-spare/mp.mpf("3.13"))
left=min(first)-beta
right=max(first)-alpha
assert 15<left<right<22.5
cap=mp.floor((down-short/2)*mp.sqrt(2305)/mp.mpf("3.13"))
# Opposite bounding corners of numerator and denominator.
deltas=[]
for theta in [22.5,45,60]:
    c=mp.cos(mp.radians(theta))
    for u,v in [(a,b),(b,a)]:
        deltas.append(abs(mp.degrees(mp.acos((c-u*u)/(1-v*v)))-theta))
drift=cap*max(deltas)
miss=min(left-15,mp.mpf("22.5")-right)
assert miss>drift and r["result"]["excluded"] and cap==r["result"]["cap"]
assert 2*mp.sin(mp.radians(miss/2))>=r["result"]["gap"]
assert r["result"]["gap"]>r["result"]["reach"]
print("Heading after turn 2",float(left),float(right),"degrees. Minimum miss",float(miss),"drift at most",float(drift),"remaining turns",int(cap))

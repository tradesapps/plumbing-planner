"""Frozen finite-main challenge for #232. Stdlib only. Distances in inches.

Two exact vent directions and four coaxial openings are supplied as site
input. Even-numbered positives hold the real inlet at both cut ends.
An inlet pin gives the first wye station, never a connector size.
"""
import json
import math
from random import Random
import sys
from pair_reference import construct, distance

SEED = 2321232
X_PER_INCH = 48 / math.sqrt(2305)


def station(grade, main_x):
    # Backwards from the virtual wye intersection at the main.
    g = grade / 12
    advance = 16 * math.sqrt(2305 / (2303 + 192*g - 2303*g*g))
    return main_x * (1 + g/48) - advance * (1 + g*g) + 5.375*g


def designs():
    rng = Random(SEED)
    # The last stop can be no farther than this with a full outlet hub.
    last_x = 52 - 2.375 * X_PER_INCH
    for name in ("center", "shift", "allowance", "short"):
        for i in range(32):
            a, b = (rng.randint(365000, 465000) / 1e6 for _ in "AB")
            g = a/12
            limit = station(a, last_x - 8 * X_PER_INCH)
            bore = rng.randint(2640000,2710000)/1e6
            spare = (bore - 2.5*math.hypot(1,g) - 2.25*g)/2
            air = spare + .0625*math.hypot(1,g)
            offset = {
                "center": -rng.uniform(.05,.26),
                "shift": rng.uniform(.006,.015),
                "allowance": spare + rng.uniform(.01,.03),
                "short": air + rng.uniform(.009,.019),
            }[name]
            ax = round(limit + offset,6)
            bx = rng.randint(26120000,26600000)/1e6
            assert 25.5 < ax <= 26
            site = dict(A=dict(x=ax,diameter=bore),B=dict(x=bx,diameter=2.75),
                        vents=dict(A=a,B=b))
            pins = []
            item = dict(id=f"{name}-{i:02d}",group=name,site=site,pins=pins)
            if name == "short":
                assert ax - air > limit
                item["reference"] = dict(expected="short",limit=limit,air=air)
            else:
                # Aim at an interior station, choose a target outlet first,
                # then solve B's length by reversing the scalar endpoint.
                x = ax if name=="center" else limit-rng.uniform(.003,.006)
                outlet_gap = (limit-x)/((1+g/48)*X_PER_INCH) * rng.uniform(.32,.66)
                aim = last_x - outlet_gap*X_PER_INCH
                r=b/12
                ratio=math.sqrt(2305/(2303+192*r-2303*r*r))
                vx=ratio/math.sqrt(1+ratio*ratio*(1+r*r))
                tilt=math.atan(1/32)
                beta=math.asin(r*vx)
                theta=math.acos((math.sqrt(.5)-math.sin(tilt)*math.sin(beta))/
                              (math.cos(tilt)*math.cos(beta)))-math.atan(1/ratio)
                shift=(1+r*r)*ratio*math.sin(theta)*math.cos(tilt)+math.cos(theta)*math.cos(tilt)+r*math.sin(tilt)
                cut=(station(b,aim)-bx)/shift-3
                assert 1.5 < cut < 8
                axes=dict(A=x,B=bx)
                gold=construct(site,site["vents"],cut,axes,"B")
                assert min(t["physical"] for t in gold["checks"])>0
                assert (min(t["allowance"] for t in gold["checks"])>0)==(name!="allowance")
                if i%2==0 and name!="allowance":
                    pins.append(dict(id="inlet",**gold["tubes"]["inlet"]))
                item["reference"]=dict(expected="reserve" if name=="allowance" else "fit",
                                       cut=cut,axes=axes,**gold)
            yield item


def audit(path):
    with open(path,encoding="utf8") as f:
        results=json.load(f)
    samples=list(designs())
    assert len(results)==len(samples)
    worst=0
    count=0
    for row,s in zip(results,samples):
        assert row["id"]==s["id"]
        if not row["selected"]:
            continue
        q=row["selected"]
        site=s["site"]
        assert all(site["vents"][k]==q[k]["grade"] for k in "AB")
        gold=construct(site,site["vents"],q["cut"],{k:q[k]["x"] for k in "AB"},q["offsetSide"])
        assert min(t["physical"] for t in gold["checks"])>=-1e-9
        assert (min(t["allowance"] for t in gold["checks"])>=-1e-9)==(q["status"]=="fit")
        assert set(row["ends"])==set(gold["tubes"])
        for key,p in gold["tubes"].items():
            assert row["ends"][key]["size"]==p["size"]
            worst=max(worst,*(distance(p[k],row["ends"][key][k]) for k in ("a","z")))
        for pin in s["pins"]:
            assert all(distance(gold["tubes"][pin["id"]][k],pin[k])<1e-9 for k in ("a","z"))
        count+=1
    assert worst<1e-8
    print(json.dumps(dict(replayed=count,maxEndpointError=worst)))


if __name__=="__main__":
    if len(sys.argv)==3 and sys.argv[1]=="--audit":
        audit(sys.argv[2])
    else:
        print(json.dumps(list(designs()),allow_nan=False))

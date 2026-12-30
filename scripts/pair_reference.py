"""Independent scalar construction and audit for #232. Python 3.10+, stdlib.

No app geometry, fitted paths or calls to the search implementation. The
seeded design fixes all cases before discovery. Pass the JSON on stdout
to scripts/pair-challenge.ts. Audit its selected endpoints with --audit.
"""
import json
import math
from random import Random
import sys

SEED = 2321229


def point(x, y, z):
    return dict(x=x, y=y, z=z)


def step(p, v, d):
    return {k: p[k] + d * v[k] for k in "xyz"}


def distance(a, b):
    return math.dist([a[k] for k in "xyz"], [b[k] for k in "xyz"])


def construct(site, grades, cut, stations=None, bends="A"):
    tubes = {}
    joints = {}
    checks = []

    def tube(key, size, a, b, engagement):
        gap = distance(a, b) - engagement
        assert gap >= -1e-9, (key, gap)
        if not key.endswith("vent"):
            run = math.hypot(b["x"] - a["x"], b["z"] - a["z"])
            assert 48 * (a["y"] - b["y"]) >= run - 1e-8, key
        tubes[key] = dict(size=size, a=a, z=b)

    for side, hand in [("A", 1), ("B", -1)]:
        g = grades[side] / 12
        x, diameter = site[side]["x"], site[side]["diameter"]
        dx = stations[side] - x if stations else 0
        x += dx
        z, anchor = 30 - hand * 16, 13 - hand * 3
        norm = math.sqrt(1 + g*g)
        wall = point(1/norm, -g/norm, 0)
        down = point(-g/norm, -1/norm, 0)
        start = point(anchor, 24, z)
        # Intersect the wall line with a perpendicular through the vent
        # endpoint or the chosen plate/deck midpoint.
        def turn(x0, y0):
            xx = (x0 + g * (24 - y0 + g * anchor)) / (1 + g*g)
            return point(xx, 24 - g * (xx - anchor), z)
        tee, top = turn(anchor + 6, 72), turn(x, .375)
        h = 1 / math.sqrt(2305)
        stub = point(-g*h, -h, hand*math.sqrt(1 - h*h*(1+g*g)))
        elbow = step(start, wall, -37/16)
        tube(side+".stub", 2, step(elbow, stub, -10), step(elbow, stub, -37/16), .75)
        tube(side+".arm", 2, start, step(tee, wall, -35/32), 1.5)
        tube(side+".vent", 1.5, step(tee, down, -35/16), point(anchor+6,72,z), .687)
        tube(side+".wall", 2, step(tee, wall, 31/16), step(top, wall, -37/16), 1.5)
        # Direct ratio of branch X advance to transverse advance. Calculate
        # the offset direction by azimuthal difference on the unit sphere.
        ratio = math.sqrt(2305 / (2303 + 192*g - 2303*g*g))
        vz = 1 / math.sqrt(1 + ratio*ratio*(1 + g*g))
        vx = ratio * vz
        v = point(vx, -g*vx, hand*vz)
        active = cut[side] if isinstance(cut, dict) else cut if side == bends else 0
        mid = 3 + active if active else 0
        tilt = math.atan(1/32)
        grade_angle = math.asin(g*vx)
        delta = math.acos((math.cos(math.pi/4)-math.sin(tilt)*math.sin(grade_angle)) /
                          (math.cos(tilt)*math.cos(grade_angle)))
        bearing = math.atan2(hand*vz, vx) + delta
        w = point(math.cos(bearing)*math.cos(tilt), -math.sin(tilt),
                  math.sin(bearing)*math.cos(tilt))
        advance = ratio*(16-hand*mid*w["z"])
        fall = g*advance - mid*w["y"]
        wx = (x + advance + mid*w["x"] + g*(fall-5.375)) / (1 + g/48)
        wy = -5-wx/48
        joint = point(wx, wy, 30)
        low = point(x+g*(wy+fall-.375), wy+fall, z)
        joints[side] = joint
        tube(side+".drop", 2, step(top, down, 37/16), step(low, down, -3.25), 1.5)
        final_stop = step(joint, v, -4.625)
        if mid:
            # Start from the two pipe stops. The straight legs have equal
            # exposed length. Subtract the ends of the pair and the jog.
            initial_stop = step(low, v, 3.25)
            leg = (distance(initial_stop,step(final_stop,w,-mid))-3)/2
            p = step(initial_stop,v,leg)
            q = step(final_stop,v,-leg)
            tube(side+".before", 2, initial_stop,p,1.5)
            tube(side+".middle", 2, step(step(p,v,1.5),w,1.5),step(step(q,v,-1.5),w,-1.5),1.5)
            assert abs(distance(tubes[side+".middle"]["a"],tubes[side+".middle"]["z"])-active) < 1e-9
            tube(side+".branch",2,q,final_stop,1.5)
        else:
            tube(side+".branch", 2, step(low,v,3.25),final_stop,1.5)
        checks.append({"side":side,"physical":(diameter-2.375*norm-2.25*g)/2 - abs(dx),
                       "allowance":(diameter-2.5*norm-2.25*g)/2 - abs(dx)})
    main = point(48*h,-h,0)
    first,last = sorted(joints.values(),key=lambda p:p["x"])
    assert distance(first,last) >= 8-1e-10
    tube("inlet",3,point(0,-5,30),step(first,main,-4.125),1.5)
    tube("bridge",3,step(first,main,.875),step(last,main,-4.125),3)
    tube("outlet",3,step(last,main,.875),point(52,-5-52/48,30),1.5)
    return dict(tubes=tubes,checks=checks)


def designs():
    rng = Random(SEED)
    for name in ("direct","narrow","offset","long","reserve","blocked"):
        for i in range(16 if name in ("reserve","blocked") else 24):
            a,b = rng.uniform(20.6,22.1),rng.uniform(30.8,31.8)
            da,db = rng.uniform(2.615,2.685),rng.uniform(2.615,2.685)
            ga,gb = rng.uniform(.374,.48),rng.uniform(.374,.48)
            cut = 0
            if name == "narrow":
                da = rng.uniform(2.569,2.571)
                ga = rng.uniform(.354,.359)
                if i%2:
                    db,gb = da,ga
            elif name == "offset":
                a = rng.uniform(22.4,24.2)
                b = a+rng.uniform(4.1,6.5)
                cut = rng.uniform(1.78,2.45)
            elif name == "long":
                a = rng.uniform(24.4,25.3)
                b = a+rng.uniform(2.20,2.33)
                cut = rng.uniform(2.91,2.98)
                gb=ga
            elif name == "reserve":
                da = rng.uniform(2.50,2.55)
            elif name == "blocked":
                db = rng.uniform(2.385,2.42)
            site = dict(A=dict(x=round(a,6),diameter=round(da,6)),
                        B=dict(x=round(b,6),diameter=round(db,6)))
            grades = dict(A=ga,B=gb)
            gold=construct(site,grades,cut)
            physical = min(c["physical"] for c in gold["checks"])
            allowance = min(c["allowance"] for c in gold["checks"])
            label = "blocked" if physical<0 else "reserve" if allowance<0 else "fit"
            assert label == (name if name in ("reserve","blocked") else "fit"), (name,i,label)
            yield dict(id=f"{name}-{i:02d}",group=name,site=site,
                       reference=dict(grades=grades,cut=cut,expected=label,**gold))


def transition():
    """Fresh positives: make the two wyes almost touch without using the app.

    Choose a known connector cut, target an exposed link gap, and solve
    for the B bore center from the two scalar main intersections.
    """
    rng = Random(2321230)
    for i in range(48):
        group=["edge","sliver","grade"][i//16]
        ga, gb = .5,.375
        cut=rng.uniform(2.72,3.16)
        gap=rng.uniform(.002,.055)
        if group=="sliver":
            cut=rng.uniform(3.189,3.191)
            gap=rng.uniform(.0001,.0009)
        if group=="grade":
            ga,gb=rng.uniform(.49,.5),rng.uniform(.354,.367)
            cut=rng.uniform(3.181,3.191)
            gap=rng.uniform(.0002,.0025)
        grades={"A":ga,"B":gb}
        a=round(rng.uniform(24.7,25.5),6)
        site={"A":{"x":a,"diameter":2.625},"B":{"x":30,"diameter":2.625}}
        # At fixed grade the derivative of B wye X w.r.t. the station
        # is 1/(1+g/48). Main length per inch of X is sqrt(2305)/48.
        bridge=construct(site,grades,cut)["tubes"]["bridge"]
        excess=distance(bridge["a"],bridge["z"])-3-gap
        site["B"]["x"]=round(30-excess*(48+gb/12)/math.sqrt(2305),6)
        gold=construct(site,grades,cut)
        bridge=gold["tubes"]["bridge"]
        assert abs(distance(bridge["a"],bridge["z"])-3-gap)<1e-6
        assert all(c["allowance"]>0 for c in gold["checks"])
        yield dict(id=f"{group}-{i:02d}",group=group,site=site,
                   reference=dict(grades=grades,cut=cut,expected="fit",**gold))


def shifted():
    """Tight opposing branches with planted stations away from the bore centers."""
    rng=Random(2321231)
    for i in range(48):
        group=["inside","asymmetric","rim","reduced"][i//12]
        ga=rng.uniform(.47,.5)
        gb=rng.uniform(.355,.38)
        cut=rng.uniform(3.179,3.189)
        grades={"A":ga,"B":gb}
        a=round(rng.uniform(24.85,25.15),6)
        da,db=(2.75,2.75) if group!="asymmetric" else (2.613,2.75)
        # Use most of the extra space on the two sides, with independent
        # factory lengths and chosen fall. Reduced intentionally exceeds
        # the requested allowance while still clearing the timber.
        share={"inside":.64,"asymmetric":.86,"rim":.975,"reduced":1.37}[group]
        dx={k:share*(d/2-1.25*math.hypot(1,grades[k]/12)-1.125*grades[k]/12)
            for k,d in zip("AB",(da,db))}
        site={"A":{"x":a,"diameter":da},"B":{"x":30,"diameter":db}}
        axes={"A":a-dx["A"],"B":30+dx["B"]}
        tube=construct(site,grades,cut,axes)["tubes"]["bridge"]
        excess=distance(tube["a"],tube["z"])-3-rng.uniform(.001,.004)
        site["B"]["x"]=round(30-excess*(48+gb/12)/math.sqrt(2305),6)
        axes["B"]=site["B"]["x"]+dx["B"]
        gold=construct(site,grades,cut,axes)
        label="reserve" if group=="reduced" else "fit"
        assert all(c["physical"]>0 and (c["allowance"]>0)==(label=="fit") for c in gold["checks"])
        yield dict(id=f"{group}-{i:02d}",group=group,site=site,
                   reference=dict(grades=grades,cut=cut,expected=label,axes=axes,**gold))


def audit(path):
    with open(path,encoding="utf8") as f:
        results=json.load(f)
    samples=list(shifted() if results[0]["id"]=="inside-00" else transition() if results[0]["id"]=="edge-00" else designs())
    assert len(results)==len(samples)
    error=0
    replayed=0
    for row,example in zip(results,samples):
        assert row["id"]==example["id"]
        if not row["selected"]:
            continue
        sel = row["selected"]
        gold=construct(example["site"],{s:sel[s]["grade"] for s in "AB"},sel["cut"],{s:sel[s]["x"] for s in "AB"},sel.get("offsetSide","A"))
        assert set(gold["tubes"])==set(row["tubes"])
        for key,p in gold["tubes"].items():
            got=row["tubes"][key]
            assert got["size"]==p["size"]
            error=max(error,distance(got["a"],p["a"]),distance(got["z"],p["z"]))
        assert min(c["physical"] for c in gold["checks"])>=-1e-9
        ok=min(c["allowance"] for c in gold["checks"])>=-1e-9
        assert sel["status"]==("fit" if ok else "reserve")
        replayed+=1
    assert error < 1e-8
    print(json.dumps(dict(audited=replayed,maxEndpointError=error)))


def exported(path):
    """Regenerate the selected trial without any JS numerical geometry."""
    with open(path, encoding="utf8") as f:
        row=json.load(f)
    site=row.get("settings",row)["site"]
    sel=row["selected"]
    actual = dict(A=sel["cut"], B=sel["secondCut"]) if "secondCut" in sel else sel["cut"]
    gold=construct(site, {k:sel[k]["grade"] for k in "AB"},actual,
                   {k:sel[k]["x"] for k in "AB"},sel.get("offsetSide","A"))
    for k,lean in site.get("vents",{}).items():
        if lean is None:
            continue
        assert sel[k]["grade"] == lean
        vent=row["ends"][k+".vent"]
        a,b=vent["a"],vent["z"]
        assert abs(b["z"]-a["z"])<1e-9
        assert abs((b["x"]-a["x"])*12/(b["y"]-a["y"])-lean)<1e-9
    reading = row.get("settings",{}).get("reading")
    if reading:
        p = gold["tubes"]["A.arm"]["z"]
        tol = 0 if reading["mode"] == "literal" else reading["step"]/2
        assert abs((p["x"]-10)-reading["run"]) <= tol+1e-9
        assert abs((24-p["y"])-reading["drop"]) <= tol+1e-9
    for pin in row.get("settings",{}).get("pins",[]):
        end=row["ends"][pin["id"]]
        assert pin["size"]==end["size"] and all(distance(end[k],pin[k])<1e-9 for k in ("a","z"))
    assert set(gold["tubes"])==set(row["ends"])
    error=0
    for key,tube in gold["tubes"].items():
        got=row["ends"][key]
        assert got["size"]==tube["size"]
        error=max(error,*(distance(got[k],tube[k]) for k in ("a","z")))
    assert error<1e-8
    assert min(c["physical"] for c in gold["checks"])>=-1e-9
    ok=min(c["allowance"] for c in gold["checks"])>=-1e-9
    assert sel["status"]==("fit" if ok else "reserve")
    print(json.dumps(dict(checked=len(gold["tubes"]),maxEndpointError=error,bores=gold["checks"])))


if __name__=="__main__":
    if len(sys.argv)==3 and sys.argv[1]=="--export":
        exported(sys.argv[2])
    elif len(sys.argv)==3 and sys.argv[1]=="--audit":
        audit(sys.argv[2])
    else:
        print(json.dumps(list(shifted() if "--shifted" in sys.argv else transition() if "--transition" in sys.argv else designs()),allow_nan=False))

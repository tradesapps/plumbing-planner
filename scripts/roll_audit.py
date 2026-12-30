"""Independently check angle exclusions and reconstruct the selected trials.

Requires mpmath 1.3.0. The interval calculation uses only arithmetic and
square roots. A failed assertion leaves the exclusion unverified.
"""
import json
import sys
from mpmath import iv
from reverse_replay import replay

iv.dps = 40
I = iv.mpf


def frame(row):
    a, p, m = row["settings"], row["r"]["section"], row["r"]["main"]
    reserve = I(row.get("reserve",0))
    x = I(p["extent"]["shower"])
    hand = 1 if m["x"] > x else -1
    assert m["sign"] == 1 and p["grade"] == a["pitch"] == .25
    deck = I(a["deck"])
    low = row["low"]
    bay = low["bay"]
    studs = list(map(I, bay["studs"]))
    thickness = deck + I(bay["plate"])
    post, bore = I(bay["studWidth"])/2, I(low["hole"])/2
    if a["source"] == "print":
        inset, reach = I(11)/16, I(6.59375)
    else:
        inset, reach = I(.69), I(6.81)
    c, s = 48/iv.sqrt(2305), 1/iv.sqrt(2305)
    # Work in plan yaw. Two equal turns at positive fall have cos(yaw)
    # equal to minus the product of the two grades.
    cy = -I(1)/2304
    sy = iv.sqrt(1-cy*cy)
    dx, dz = 2*hand*cy*sy, cy*cy-sy*sy
    # Locate the first trap port from the bisector of the two inlet axes.
    # Their transverse displacement is independent of the trap arm length.
    bis = iv.sqrt((1+1/iv.sqrt(2))/2)/(1+c)
    sideways = -a["side"]*iv.sqrt(1-2*(1+c)*bis*bis)
    def coordinate(i, along, across):
        return (i+((inset+1.5)*(-s*along*bis+sideways*across))
                + s*along+reach*c*along)
    X = coordinate(x, dx, hand*dz)
    Z = coordinate(I(row["r"]["fixtureZ"]), dz, -hand*dx)
    distance = I(row["choice"]["tail"])+I(1.9375)+I(3.25)
    width = I(row["choice"]["span"]) if "span_box" not in row else I(row["span_box"])/row["unit"]
    ca = (1/iv.sqrt(2)-s*s)/(c*c)
    sa = iv.sqrt(1-ca*ca)
    # Choose a virtual station at main start. Backtrack from that station
    # along the diagonal and return until reaching the second sweep.
    def tap_depth(length):
        x1 = X+c*((length+distance)*dx+width*hand*sy)
        z1 = Z+c*((length+distance)*dz+width*cy)
        diagonal = (I(m["x"])-x1)*hand/sa
        run = I(m["z"])-diagonal*ca-z1
        return I(m["depth"])-(diagonal+run)/48-s*(distance+width)
    if "span_box" in row:
        # Evaluate the depth at one end and use the exact plan slopes
        # across the box. Avoid subtracting two uncertain long runs.
        interval=width
        width=interval.a
        before=tap_depth(0)
        change=tap_depth(1)-before
        before+=(interval-width)*((c*cy+c*sy*(1-ca)/sa)/48-s)
    else:
        before = tap_depth(0)
        change = tap_depth(1)-before

    def blocked(cell):
        u = I([cell["a"],cell["b"]])/row["unit"]
        norm = iv.sqrt(1+u**2)/c
        xrate, zrate = (s*dx+u*hand*dz)/c, (s*dz-u*hand*dx)/c
        # The two end positions of a linear arm advance give the signed
        # miss at the center plane. Solve for the zero crossing.
        def miss(L):
            return Z+L*c*dz+zrate*(thickness/2+before+change*L)-I(low["z"])
        L = -miss(0)/(c*dz+zrate*change)
        depth = before+change*L
        origin = X+L*c*dx
        def at(y):
            return origin+(depth+y)*xrate
        start, end = at(thickness), at(deck+12)
        factor = iv.sqrt(1+xrate**2)
        tilt = iv.sqrt(xrate**2+zrate**2)
        reason = cell["reason"]
        if reason == "next":
            sweep_span=I(row["span_box"])/row["unit"] if "span_box" in row else I(row["choice"]["span"])
            center=X+c*((L+distance)*dx+sweep_span*hand*sy)
            need=I(p["width"])/2+1.5
            return ((center-I(p["gates"][0]["x"]))*hand<need or
                    (I(p["gates"][1]["x"])-center)*hand<need)
        if reason == "lip":
            lip_depth = depth-(L+reach)*s+c-(inset+1.5)*iv.sqrt((1+1/iv.sqrt(2))/2)-inset-.75
            return lip_depth < reserve
        if reason == "edge":
            if row["entry"]=="angled":
                shift=abs(zrate)*thickness/2
                width=bore*iv.sqrt(1+zrate**2)
            else:
                shift,width=I(0),bore
            gap=shift+width+reserve
            return I(low["z"])<gap or I(low["wall"]["face"])-I(low["z"])<gap
        if reason == "hub":
            return ((depth-reserve)*norm < I(2.1875)+I(.687)+I(1.25)*tilt)
        if reason == "stud":
            limit = I(.95)*factor+post+reserve
            return any((start < n+limit or end < n+limit) and
                       (start > n-limit or end > n-limit) for n in studs)
        if reason == "seat":
            angled = row["entry"] == "angled"
            target = start if angled else at(thickness/2)
            limit = post+reserve+(factor*bore if angled else bore)
            return any(abs(n-target)<limit for n in studs)
        if reason == "bore":
            assert row["entry"] == "square"
            return thickness*tilt/2+I(.95)*norm > bore
        if reason in ["deck","bay"]:
            limit = I(p["width"])/2+(I(.95)*factor if reason=="deck" else I(1.25))
            positions = [at(0)] if reason=="deck" else [
                at(0),origin,origin+xrate*(I(2.1875)+I(.687))/norm]
            return any(hand*(I(p["gates"][0]["x"])-k)<limit or
                       hand*(k-I(bay["far"]))<limit for k in positions)
        if reason == "rise":
            return tilt>1
        raise AssertionError("Unsupported reason "+reason)
    def certify(cell, remaining=12):
        if blocked(cell):
            return True
        # Repeated appearances of u in the independent expression may
        # enclose a wider interval. Bisect again without dropping endpoints.
        mid = (cell["a"]+cell["b"])//2
        if not remaining or not cell["a"]<mid<cell["b"]:
            return False
        return certify({**cell, "b":mid},remaining-1) and certify({**cell,"a":mid},remaining-1)
    return certify


def audit(rows):
    total = hits = coarse_misses = excluded = 0
    for row in rows:
        test = frame(row)
        stop = -row["unit"]
        assert row["unit"] == 2**40 and not row["stopped"]
        for cell in row["cells"]:
            assert stop == cell["a"] < cell["b"]
            stop = cell["b"]
            if cell["state"] == "blocked":
                assert test(cell), cell
                total += 1
            else:
                assert not row["excluded"]
        assert stop == row["unit"]
        if row["excluded"]:
            assert not row["witnesses"] and not row["coarse"]
            excluded += 1
        for packet in row["witnesses"]:
            assert packet["r"] == row["r"] and packet["low"] == row["low"]
            assert packet["entry"] == row["entry"] and packet["settings"] == row["settings"]
            for k in ["span","tail"]:
                assert row["choice"][k] == packet["choice"][k]
            replay(packet,row.get("reserve",0))
            hits += 1
        if row["witnesses"] and not row["coarse"]:
            coarse_misses += 1
    print(len(rows),"layouts,",total,"blocked intervals checked,",excluded,
          "excluded layouts,",hits,"replayed centers,",coarse_misses,"empty grids recovered")


if __name__ == "__main__":
    audit(json.load(sys.stdin))

"""Follow the plumb cut through two street elbows to the wye independently."""
import json
from math import cos, dist, hypot, pi, sin, sqrt
import sys
from bay_return_controls import along, dot


def replay(row, geometry=False):
    site = row["site"]
    p, m, a = site["section"], site["main"], row["settings"]
    assert row["exception"] == (not p["limits"]["smallBends"])
    assert a["source"] in ("print", "table") and a["side"] in (-1, 1)
    assert a["pitch"] >= p["grade"] and not a["header"]
    g = p["grade"] / 12
    sign = m["sign"]
    hand = 1 if m["x"] > p["extent"]["shower"] else -1
    if a["source"] == "print":
        hub, A, B, branch_stop, main_back = .6875, 6.59375, 4.75, 4.65625, .8125
    else:
        hub, A, B, branch_stop, main_back = .69, 6.81, 4.88, 4.63, .88
    drop, feed, diagonal, front, back = row["lengths"]
    assert drop >= a["deck"]+.75 and a["hole"] >= 2.375
    assert min(feed, diagonal, front, back) >= 1.5 - 1e-8
    axis = (0, -g/hypot(1,g), sign/hypot(1,g))
    inlet = (0, -1/hypot(1,g), -sign*g/hypot(1,g))
    theta = pi/8
    # Sweep a cone about plumb until the middle direction makes the
    # required angle with the trap inlet. Use the specified side.
    def middle(az):
        return (a["side"]*hand*sin(theta)*cos(az), -cos(theta), -sign*sin(theta)*sin(az))
    lo, hi = -pi/2, pi/2
    for _ in range(70):
        phi = (lo+hi)/2
        if dot(middle(phi), inlet) < cos(theta):
            lo = phi
        else:
            hi = phi
    w = middle(phi)
    assert abs(dot(w,inlet)-cos(theta)) < 1e-10
    shower = (p["extent"]["shower"],a["deck"],site["fixtureZ"])
    first = along(shower, (0,-1,0), drop+hub)
    second = along(first, w, 1.5+hub)
    trap = along(second, inlet, 1.5-2.5)
    assert -trap[1] >= 1.75-1e-8
    for x in [0, A]:
        bottom = along(along(trap,axis,x),inlet,B)
        assert -bottom[1]+1.25+a["required"] <= p["joistDepth"]+1e-8
    turn = along(trap, axis, A+feed+1.5)
    main_start = (m["x"],-m["depth"],m["z"])
    join = along(main_start,axis,front+5-main_back)
    end = along(join,axis,main_back+back)
    target = (m["x"],-m["depth"]-g*m["length"],m["z"]+sign*m["length"])
    length = dist(turn,join)
    b = [(v-u)/length for u,v in zip(turn,join)]
    error = max(abs(length-diagonal-1.5-branch_stop),dist(target,end),
                abs(dot(b,axis)-sqrt(.5)),abs(-12*b[1]/hypot(b[0],b[2])-a["pitch"]),
                abs((join[2]-m["z"])*sign-row["station"]))
    assert error < 1e-8
    edge = site["extent"] if sign>0 else 0
    assert (turn[2]-edge)*sign >= 4-1e-9
    for gate in p["gates"]:
        assert min(abs(t[0]-gate["x"]) for t in [first,second,trap])-p["width"]/2 >= 1.5
    if geometry:
        return dict(trap=trap,feed=along(trap,axis,A),axis=axis,turn=turn)
    return error


if __name__=="__main__":
    rows=json.load(open(sys.argv[1]) if len(sys.argv)>1 else sys.stdin)
    if isinstance(rows,dict):
        rows=[rows]
    print(len(rows),"inlet replays, maximum residual",max(map(replay,rows)))

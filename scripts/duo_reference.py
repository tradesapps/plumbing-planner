"""Generate the two-elbow geometry by rolling the second bend about the first.
Uses only Python's standard library, the printed takeoffs and control dimensions.
"""
from math import sin, cos, atan, atan2, radians, degrees, sqrt, hypot, acos

# angle, hub stop, spigot tip or None
parts = {319: (60, 1.25, None), 320: (60, 21/16, 35/16),
         321: (45, 1.5, None), 323: (45, 47/32, 17/8),
         324: (22.5, .5, None), 326: (22.5, 11/16, 1.5)}
grade = atan(1/48)


def trial(a, b):
    A, h, s = parts[a]
    B, j, t = parts[b]
    if s and t:
        return
    A, B = radians(A), radians(B)
    length = (s or h) + (t or j) + (0 if s or t else 1.5)
    # +Z now points down. Start with the first rotation toward X and
    # rotate the second bend plane until the outlet has the required grade.
    rollcos = (cos(A)*cos(B) - sin(grade)) / (sin(A)*sin(B))
    if abs(rollcos)>1:
        return
    lateral, ahead = [], []
    for sign in [-1, 1]:
        roll = sign*acos(rollcos)
        ex = cos(B)*sin(A)+sin(B)*cos(A)*cos(roll)
        ey = sin(B)*sin(roll)
        angle = atan2(ey,ex)
        lateral.append(-length*sin(A)*sin(angle))
        ahead.append(length*sin(A)*cos(angle))
    assert abs(sum(lateral))<1e-12 and abs(ahead[0]-ahead[1])<1e-12
    # Lay out the endpoint from the other end of this dogleg. A positive
    # final straight is required. Solve by Pythagoras, then rotate in plan.
    x = max(lateral)
    z = sqrt(32**2 + .375**2 - x*x)
    tail = (z-ahead[0])/cos(grade)
    assert tail>=j+.75
    yaw = degrees(atan2(.375,32)-atan2(x,z))
    required = .75+.75+h+length*cos(A)+tail*sin(grade)
    return x, yaw, required


rows = {(a,b): result for a in parts for b in parts if (result:=trial(a,b))}
assert len(rows)==12 and min(x for x,_,_ in rows.values())>.5
assert min(rows,key=lambda k:rows[k][-1])==(319,323)
assert all(d>5 for _,_,d in rows.values())
for (a,b),(x,yaw,d) in sorted(rows.items(), key=lambda item:item[1]):
    print(a,b, "offset %.7f, swing %.7f degrees, required depth %.7f" % (x,yaw,d))

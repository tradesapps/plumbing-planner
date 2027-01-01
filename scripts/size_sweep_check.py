"""Independent check of top-ranked options. Read scripts/size-sweep.ts JSONL."""
import json
from math import dist, sqrt, hypot
import sys


def xyz(point):
    return tuple(point[name] for name in 'xyz')


def intercept(p, s, d):
    # Bisect the angle of the incoming side arm, independent of projection.
    axis = [b-a for a,b in zip(p,d)]
    lo, hi = 0, 1
    for _ in range(70):
        mid = (lo+hi)/2
        j = tuple(a+mid*b for a,b in zip(p,axis))
        cosine = sum((a-b)*c for a,b,c in zip(j,s,axis)) / (dist(j,s)*dist(p,d))
        if cosine < sqrt(.5):
            lo = mid
        else:
            hi = mid
    return j


def verify(case):
    small, limited, a, b, choice = (case[k] for k in ('small','limited','p','s','choice'))
    # The P source already has to carry a. No post-merge fitting can
    # rescue an overloaded source, or discharge into an undersized outlet.
    if a > 35 or b > 8 or (a+b > 35 and limited):
        assert choice is None
        return 0
    if small:
        p, s, d = (0,1.625,0), (24,2,-18), (78,0,0)
        inlet, side, outlet = 1.5, 1.5, 2
        through = 2 if limited else 1.5
    else:
        p, s, d = (0,3,0), (48,3.5,30), (144,0,0)
        inlet, side = 3, 2
        through = outlet = 4 if a+b > 35 else 3
    assert choice and not choice['yellow']
    j = intercept(p,s,d)
    joint, = choice['joins']
    assert joint['part']=='601'
    assert (joint['outlet'],joint['through'],joint['side']) == (outlet,through,side)
    assert dist(xyz(joint['point']),j) < 1e-8
    assert abs(choice['inches']-dist(p,d)-dist(s,j)) < 1e-8
    assert choice['fittingCount']==1+(through!=inlet)
    expected = [(s,j,side,b), (j,d,outlet,a+b)]
    if through != inlet:
        inc, = choice['increasers']
        body = 2+3/32 if small else 4+3/16
        # Check the actual reservation on the through inlet of the #601.
        reach = 4.25-11/32+.75 if small else 5-.25+1.75
        assert inc['part']=='102' and inc['length']==body
        assert (inc['before'],inc['after'])==(inlet,through)
        station = (dist(p,j)-reach)/2
        i = tuple(x+(y-x)*station/dist(p,j) for x,y in zip(p,j))
        assert dist(xyz(inc['point']),i)<1e-8 and station>body/2
        expected.extend([(p,i,inlet,a),(i,j,through,a)])
    else:
        assert choice['increasers']==[]
        expected.append((p,j,inlet,a))
    assert len(choice['legs'])==len(expected)
    for l in choice['legs']:
        u,v=xyz(l['a']),xyz(l['b'])
        match,=[e for e in expected if dist(u,e[0])+dist(v,e[1])<1e-8]
        assert (l['size'],l['dfu'])==match[2:]
        expected.remove(match)
        grade=12*(u[1]-v[1])/hypot(u[0]-v[0],u[2]-v[2])
        assert grade>=.25-1e-10 and abs(grade-l['grade'])<1e-10
    return len(choice['legs'])


cases=set()
success=legs=0
for line in sys.stdin:
    data=json.loads(line)
    key=(data['small'],data['limited'],data['p'],data['s'])
    assert key not in cases
    cases.add(key)
    count=verify(data)
    success+=int(count>0)
    legs+=count
assert cases=={(small,limited,a,b) for small in (False,True) for limited in (False,True)
              for a in range(1,2 if small else 37) for b in range(1,2 if small else 10)}
print(len(cases),'settings,',success,'layouts,',len(cases)-success,'capacity stops,',legs,'sections')

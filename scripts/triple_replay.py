"""Independent local-frame reconstruction of wall-to-floor exports.
Pass a viewer JSON path or pipe the output of scripts/triple.ts into stdin.
No generated centers, elbow axes or acceptance flags enter this calculation.
"""
import json
from math import cos, sin, radians, dist, hypot, degrees, atan2
import sys

def plus(p,u,s):
    return tuple(x+a*s for x,a in zip(p,u))

def pitch(p):
    return -p[1]*12/hypot(p[0],p[2])

def run(s,build):
    # In the elbow's turning plane F denotes forward, R denotes the
    # tangent after a 90-degree bend. N = F cross R. Update all three.
    F=(0,-1,0)
    R=(0,0,1)
    N=(-1,0,0)
    P=(s["x"],s["startY"],0.)
    cuts=build["cuts"]
    leg={60:1.31 if s['source']=='family' else 1.25,45:1.5,22.5:.5 if s['source']=='print' else .69}
    residual=[c-(.75 if i==3 else 1.5) for i,c in enumerate(cuts)]
    slopes=[]
    centers=[]
    for i,theta in enumerate(s["turns"]):
        P=plus(P,F,cuts[i]+leg[theta])
        centers.append(P)
        phi=radians(build['rolls'][i])
        angle=radians(theta)
        R,N=(tuple(cos(phi)*a+sin(phi)*b for a,b in zip(R,N)),
             tuple(-sin(phi)*a+cos(phi)*b for a,b in zip(R,N)))
        F,R=(tuple(cos(angle)*a+sin(angle)*b for a,b in zip(F,R)),
             tuple(-sin(angle)*a+cos(angle)*b for a,b in zip(F,R)))
        slopes.append(pitch(F))
        P=plus(P,F,leg[theta])
    P=plus(P,F,cuts[3])
    T=s["end"]
    a=atan2(T["grade"],12)
    error=dist(P,(T['x'],T['y'],T['z']))
    direction=dist(F,(0,-sin(a),cos(a)))
    deck=-.75-centers[0][1]-leg[s["turns"][0]]-.75
    return dict(error=error,direction=direction,minimumGrade=min(slopes),
                exposed=min(residual),deck=deck,positions=centers)

def report(row):
    # Independent of acceptance flags. Validate raw endpoints and grade only.
    check=run(row["s"],row["build"])
    assert check["error"]<1e-8 and check["direction"]<1e-9,check
    assert check["minimumGrade"]>=.25-1e-9 and min(check["exposed"],check["deck"])>=-1e-9,check
    return check

if __name__=="__main__":
    data=json.load(open(sys.argv[1]) if len(sys.argv)>1 else sys.stdin)
    if isinstance(data,dict):
        print(json.dumps(report(data),indent=2))
    else:
        for batch in data:
            retained=[report(r) for r in batch['plans']]
            print(batch['source'],len(retained),len(set(tuple(r['s']['turns']) for r in batch['plans'])),
                  'max errors',max(k['error'] for k in retained),max(k['direction'] for k in retained))
            selected=next(r for r in batch['plans'] if r['s']['turns']==[60,45,45])
            b=selected['build']
            q=run(selected["s"],{"cuts":[round(v*16)/16 for v in b['cuts']],"rolls":[round(v) for v in b['rolls']]})
            print('rounded trial',q['error'],'inch',degrees(2*atan2(q['direction'],(4-q['direction']**2)**.5)),'deg',q['minimumGrade'],'inch/ft')

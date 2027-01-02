"""Fresh synthetic positives, independent of the routing engine.

Use unit directions and the forward equations for two #324 elbows.
Each separate branch lies completely on its own side of the trunk.
Keep witness bends outside the terminal-only input file.
"""
import json,random,sys
from pathlib import Path
from math import sin,cos,radians,hypot,dist

rng=random.Random(187319)
def vec(a):return dict(zip('xyz',a))
def step(p,d,t):return [a+t*b for a,b in zip(p,d)]
def unit(d):return [x/hypot(*d) for x in d]
def cross(a,b):
    return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
def turn(d,side,angle):
    theta=radians(angle)
    return unit([cos(theta)*x+sin(theta)*y for x,y in zip(d,side)])
def roll(d,theta):
    e=unit(cross(d,[0,1,0]))
    return turn(d,turn(e,cross(d,e),theta),22.5)
def inlet(sign,station,turns,tight):
    u=unit([0,-1,42])
    join=[0,5-station/42,station]
    side=turn([sign,0,0],[0,-u[2],u[1]],rng.uniform(6,25))
    arrival=turn(u,side,45)
    for _ in range(200):
        mid=roll(arrival,rng.uniform(0,360))
        first=roll(mid,rng.uniform(0,360))
        dirs=[arrival,mid,first][:turns+1]
        if all(d[1]<-.03 and d[0]*sign>.21 for d in dirs):break
    else:raise AssertionError
    lengths=[rng.uniform(13,20),rng.uniform(7,12),rng.uniform(6,13)]
    if tight:lengths=[7.125+rng.uniform(.02,.3),2.875+rng.uniform(.02,.3),1.25+rng.uniform(.02,.3)]
    path=[join]
    for d,l in zip(dirs,lengths):path.append(step(path[-1],d,-l))
    # 3x3x2 wye lateral stop 4 21/32 + .75 hub, then elbow reach 1.25.
    # First link to the wye moves at least 4 inches off the run axis.
    assert abs(path[1][0])>4
    assert lengths[0]>4+21/32+.75+1.25 and lengths[1]>2.875 and lengths[2]>1.25
    return dict(point=vec(path[-1]),axis=vec(dirs[-1]),size=2,dfu=2),path[::-1]
def generate():
    for g,k,short in [('straight',0,False),('one',1,False),('two',2,False),('tight',2,True)]:
        for idx in range(12):
            a,b=inlet(1,rng.uniform(55,70),k,short)
            c,d=inlet(-1,rng.uniform(129,143),0,False)
            assert min(p[2] for p in d)-max(p[2] for p in b)>35
            start,end=[0,5,0],[0,0,210]
            main=dict(point=vec(start),axis=vec([0,-1,42]),id='Main',size=3,dfu=8)
            sink=dict(point=vec(end),axis=main['axis'],id='Out',size=3)
            site=dict(sources=[main,dict(id='A',**a),dict(id='B',**c)],out=sink,wood=[])
            yield dict(group=g,id=g+str(idx+1),site=site),dict(A=b,B=d,main=[start,b[-1],d[-1],end])
if __name__=='__main__':
    dest=Path(sys.argv[1])
    with (dest/'terminals.ndjson').open('x') as f,(dest/'witnesses.ndjson').open('x') as answer:
        for trial,witness in generate():
            print(json.dumps(trial),file=f)
            print(json.dumps(witness),file=answer)

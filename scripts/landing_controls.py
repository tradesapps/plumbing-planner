"""Plant a pair by turning twice through 45 degrees with a chosen second roll.
The search sees only the resulting terminal, pitch and independent frame.
"""
import json
import math
from pathlib import Path
from random import Random

ROOT=Path(__file__).resolve().parents[1]
def forward(x,y,bridge,tail,turn):
    # Start in a vertical plane. Rotate the second elbow about the connecting pipe.
    m=math.sqrt(0.5)
    a=math.radians(turn)
    # Basis (lateral, up, along). Straight-through roll is 180 degrees.
    v=(0,-m,m)
    axis=(m*math.sin(a),-0.5*(1+math.cos(a)),0.5*(1-math.cos(a)))
    # Turn the entire assembly about the plumb input to point down the bay.
    phi=math.atan2(axis[0],axis[2])
    out=(0,axis[1],math.hypot(axis[0],axis[2]))
    mid=(-m*math.sin(phi),v[1],m*math.cos(phi))
    last=[s+v*(bridge+3) for s,v in zip((x,y,0),mid)]
    terminal=[s+v*(tail+1.5) for s,v in zip(last,out)]
    return dict(x=terminal[0],y=terminal[1],z=terminal[2],grade=-12*out[1]/out[2])
def controls():
    rng=Random(388582)
    for i in range(40):
        turn=rng.uniform(158,163)*(-1 if i%2 else 1)
        truth=dict(x=rng.uniform(34.5,37.5),y=rng.uniform(-4.7,-3.8),
                   bridge=rng.uniform(1.6,2.9),tail=rng.uniform(19,30),turn=turn)
        yield dict(id=i,terminal=forward(**truth),truth=truth)
if __name__=="__main__":
    body=json.dumps(list(controls()),indent=2,allow_nan=False)+"\n"
    (ROOT/"tests/landing/frozen.json").write_text(body)

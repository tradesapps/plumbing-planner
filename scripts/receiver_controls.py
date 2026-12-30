"""Freeze lower-bound controls before writing the receiver audit.
The witnesses describe paths after a single member center plane. Other members,
fitting restrictions, and wall thickness are deliberately absent from this oracle.
"""
from math import hypot,cos,sin,pi
from random import Random
from json import dumps


def generate(seed=946307):
    rng=Random(seed)
    rows=[]
    for i in range(384):
        g=rng.choice([.25,.375,.5])/12
        sign=rng.choice([-1,1])
        hole=rng.choice([2.375,2.5,2.625,3,3.25])
        slack=(hole-2.375)/2
        # Set a crossing path that uses the low side, high side, or a lateral shift.
        phi=rng.random()*2*pi
        r=slack*rng.choice([0,.65,.999999])
        start_z=52+r*cos(phi)
        start_d=4+r*sin(phi)
        width=rng.uniform(4,65)
        length=rng.choice([12,24,36,72,144])
        join=rng.choice([0,length,rng.uniform(0,length)])
        base=rng.choice([0,8,24,56,104,135])
        tie_z=base+sign*join
        # Take a waypoint between this crossing and the branch intersection.
        mid_z=(start_z+tie_z)/2 + rng.choice([0,0,-8,9])
        required=g*(hypot(width/2,start_z-mid_z)+hypot(width/2,mid_z-tie_z))
        depth=start_d+required-g*join
        tag="reachable"
        if i%3==1:
            # Even the most favorable simultaneous height and plan shifts
            # fail at each point. Generate a strict gap with margin to spare.
            depth=4-slack+g*(hypot(width,base+sign*length-52)-slack-length)-.01
            tag="short"
        if i%3==2:
            # Tangency to the fall cone at the downstream tip. Plain center
            # crossing, so this is still a positive control for the relaxation.
            depth=4+g*(hypot(width,base+sign*length-52)-length)
            tag="touch"
        rows.append([g*12,hole,width,base,depth,length,sign,tag])
    return rows


if __name__=="__main__":
    rows=generate()
    print(dumps(rows, separators=(",",":")))

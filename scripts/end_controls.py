"""Planted graded paths with a specific crossing at each of three joists.
Challenge only the necessary tests. No fit, mounting or vent claim.
"""
from itertools import product
from math import hypot
import random
import json


def generate(seed=838330):
    rng=random.Random(seed)
    for word in product("BNFU",repeat=3):
        for k in range(6):
            sign=rng.choice([-1,1])
            hand=rng.choice([-1,1])
            grade=[.25,.375,.5][k%3]
            g=grade/12
            depth=rng.choice([1.75,2.125,3.])
            h=depth
            z=rng.uniform(8,25)
            fixture=z
            width=1.5
            x0=hand*rng.uniform(3,8)
            x=-x0
            gates=[]
            for i,ch in enumerate(word):
                px=i*hand*16
                pz={"B":18,"N":rng.uniform(-25,-1),"F":rng.uniform(50,62),"U":rng.uniform(3,44)}[ch]
                h+=g*hypot(px-x,pz-z)
                if ch=="U":
                    h=max(h,10.5)
                offset=rng.uniform(-.08,.08) if ch=="B" else 0
                gates.append(dict(index=i+1,x=px,diameter=2.625,depth=h+offset if ch=="B" else 4.5))
                x,z=px,pz
            along=rng.uniform(3,22)
            tipz=rng.uniform(3,46)+along*sign
            target=hand*42
            h+=g*hypot(x-target,z-tipz)
            # A second control gives the branch less drop than even the
            # direct plan distance between the two terminals requires.
            for deficit in (False,True):
                limit=depth+g*hypot(target+x0,tipz-fixture)-.01 if deficit else h
                r=dict(section=dict(source="control",grade=grade,width=width,joistDepth=9.25,gates=gates,
                            extent=dict(shower=-x0,main=target),limits=dict(newBores=False,smallBends=True)),
                        main=dict(x=target,z=tipz-sign*along,depth=limit-along*g,sign=sign,length=along),
                        extent=48,boresZ=18)
                yield dict(r=r,depth=depth,fixture=fixture,word="".join(word),short=deficit)


if __name__=="__main__":
    print(json.dumps(list(generate()),separators=(",",":")))

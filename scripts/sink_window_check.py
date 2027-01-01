"""Independent #234 section replay. Pipe edge checks use squared distances."""
import json
import sys
from collections import Counter
from itertools import product

def inside(band, x):
    return band is not None and band["low"] - 1e-10 <= x <= band["high"] + 1e-10

def verify_bore(d, move, target, x):
    # Independently replay potential entry x at each extreme reading, face
    # and midplane. Units are inches, measured downward.
    L, e, b = d['wall'], d['error'], d['bore']
    if x < .75 + e - 1e-10 or x > .5 + move - e - L/48 + 1e-10:
        return False
    if d['hold'] is not None and abs(x - d['hold']) > 1e-10:
        return False
    radius = 1.0125 if target == 'full' else .95
    for te, be in product(set((-e,e)),repeat=2):
        delta = .5 + move + te - x
        for face in (-.75,0,.75):
            center = x + delta * (.5 + face/L)
            room = 1.0625 - abs(center - b - be)
            if room < 0 or room**2 + 1e-11 < radius**2 * (1 + (delta/L)**2):
                return False
    return True

counts=Counter()
original=set()
bores=set()
for line in sys.stdin:
    d=json.loads(line)
    if 'fixed' in d:
        original.add(tuple(d[k] for k in ('arm','wall','old','loss','deficit')))
        a=d['loss']+d['deficit']+d['arm']/48
        b=d['wall']*(d['old']-.25)/12
        for k,e in [('fixed',0),('measured',1/16)]:
            option=d[k]
            lo,hi=a+e,min(3,b-e)
            band={'low':lo,'high':hi} if lo<=hi else None
            assert option['full']==band
            assert option['lowerTee']==(max(0,lo-hi) if lo<=3 else None)
            counts[k]+=int(band is not None)
        counts['three_inch_only']+=int(a<=3<=b)
        counts['recut_entry']+=int(a<=b<3 and a<=3)
        counts['already_pinned']+=int(a<=b and a<=3)
        assert d['travel']==(None if a>3 else dict(low=max(0,a-b),high=3,mark=max(0,a-b)))
        continue
    bores.add(tuple(d[k] for k in ('wall','bore','error','hold')))
    assert len(d['trials'])==49
    for target,choice in d['choices'].items():
        w = choice['travel']
        pairs = []
        stable = []
        if w:
            assert 0<=w['low']<=w['high']<=3
        ticks=[]
        for i,t in enumerate(d['trials']):
            band=t[target]
            assert inside(w,i/16)==bool(band), (d['bore'], d['hold'],d['wall'],d['error'],i,target,w,band)
            counts['tee_marks']+=1
            if band:
                ticks.append(i/16)
                for x in (band['low'], band['high'], (band['low']+band['high'])/2):
                    assert verify_bore(d,i/16,target,x)
                    counts['positive_replays']+=1
            # An independent grid checks both sides of the computed entry interval.
            for j in range(49):
                x=j/16
                assert inside(band,x)==verify_bore(d,i/16,target,x)
                counts['entry_marks']+=1
                if inside(band,x):
                    pair = dict(move=i/16,depth=x)
                    pairs.append(pair)
                    entry_error = (0,) if d['hold'] is not None else (-1/64,1/64)
                    if all(verify_bore(d,i/16+dt,target,x+dx)
                           for dt,dx in product((-1/64,1/64),entry_error)):
                        stable.append(pair)
        assert choice['pairs']==pairs and choice['stable']==stable
        counts['pairs']+=len(pairs)
        counts['stable']+=len(stable)
        assert (w and w['mark'])==(ticks[0] if ticks else None)
assert len(original)==576 and len(bores)==360
print(dict(counts))

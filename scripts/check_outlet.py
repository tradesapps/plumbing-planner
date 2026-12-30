"""Audit all fixed-axis outlet bounds using the inverse construction.

This does not share the app's interval, grade or cone code. Check remaining
length against the numerical limit where the wyes and outlet just touch.
"""
import math
import json
import sys
from outlet_reference import designs, station, X_PER_INCH

with open(sys.argv[1],encoding="utf8") as f:
    data=json.load(f)
worst=0
for case,row in zip(designs(),data,strict=True):
    assert case["id"]==row["id"]
    for mode in ("centered","reserve","physical"):
        claim=row["record"][mode]["b"]
        site=case["site"]
        grade=site["vents"]["A"]
        g=grade/12
        od=2.375 if mode=="physical" else 2.5
        radius=(site["A"]["diameter"]-od*math.hypot(1,g)-2.25*g)/2
        assert radius >= 0
        extreme=site["A"]["x"]-(0 if mode=="centered" else radius)
        limit=station(grade,52-10.375*X_PER_INCH)
        room=10.375+(limit-extreme)/((1+g/48)*X_PER_INCH)
        diff=claim["upperMicros"]/1e6-room
        assert -1e-12<=diff<1.0001e-6, (case["id"],diff)
        assert claim["excluded"]==(room<10.375)
        worst=max(worst,diff)
print(json.dumps(dict(checks=3*len(data),maxOutwardRounding=worst)))

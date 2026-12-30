"""Bracket the B inlet travel independently of the JS construction."""
from itertools import product
from three_bound_check import check,stock,expanded,g,m
from five_bound_check import inspect,D,stock as table

def review(lo,hi,expect):
    # Offsets are receiver minus inlet. Enlarge the budget slightly.
    room=m("5.379156996359")-1.5-g*46.25
    pending=[]
    count=0
    for n in (1,2,3):
        for seq in product(stock,repeat=n):
            if min(seq[0][1],seq[-1][2])<0 or any(max(a[2],b[1])<0 for a,b in zip(seq,seq[1:])):
                continue
            count+=1
            if not check(seq,room,(lo,hi)):
                pending.append(seq)
    print(count,lo,hi,pending)
    assert count==(835 if expanded else 246)
    assert pending==([(stock[0],stock[7],stock[8])] if expect else [])

review(.25,.5,True)
review(.25,.403386,False)
review(.432994,.5,False)
assert not inspect(D,travel=.125,full_corner=True)
assert inspect(D,travel=.125)==[(table[1],table[8])]

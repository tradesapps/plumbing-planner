"""A disk covered by strips. Keep the independent interval-bearing test."""
from fractions import Fraction as F
from math import isqrt
from five_bound_check import inspect,D

def ceil_root(n):
    k=isqrt(n)
    return k+(k*k<n)

def disk(r=4500,n=8):
    # Integer millionths. x is absolute travel in either direction.
    for i in range(n):
        low=r*i//n
        high=(r*(i+1)+n-1)//n
        z=ceil_root(r*r-low*low)
        # Allow slightly more than the decimal nominal depth and travel.
        assert not inspect(D+F(z,48000000)+F(1,10**12),
                           travel=high/1e6+1e-12,full_corner=True,max_level=69)

if __name__=="__main__":
    disk()

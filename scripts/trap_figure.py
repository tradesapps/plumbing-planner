"""Read line centers from one pinned DC-DWV figure. No inference about a molded angle."""
import hashlib
from itertools import combinations
import json
import math
from pathlib import Path
import sys

import fitz

PDF = "80e0682c02b0b58de6ab75b32940f73a845cfd0e9ab52989fb8358f4195736fb"


def samples(mask, edge, first, last, center):
    points = []
    for i in range(first, last + 1):
        indices = [j for j in range(center - 12, center + 13)
                   if mask[(1061 * j + i) if edge == "in" else (1061 * i + j)]]
        # Ignore annotations crossing the lip and the ends of the stroke.
        if 6 <= len(indices) <= 10 and indices[-1] - indices[0] + 1 == len(indices):
            points.append((i, (indices[-1] + indices[0]) / 2))
    return points


def fit(points):
    n = len(points)
    x = sum(i for i, _ in points)/n
    y = sum(j for _, j in points)/n
    slope = sum((i-x)*(j-y) for i,j in points) / sum((i-x)**2 for i,_ in points)
    return {"count": n, "slope": slope,
            "maxResidual": max(abs(j-y-(i-x)*slope) for i,j in points)}


def limits(points, error):
    # Intercept windows overlap iff every pair overlaps.
    lo, hi = -math.inf, math.inf
    for (x,y),(u,v) in combinations(points, 2):
        lo = max(lo, (v-y-2*error)/(u-x))
        hi = min(hi, (v-y+2*error)/(u-x))
    return (lo, hi) if lo <= hi else None


def angle(a,b):
    # Pixel coordinates grow right and down. The outward lip normals
    # are (a,-1) at the inlet and (1,-b) at the outlet.
    return math.degrees(math.atan2(abs(1-a*b),a+b))


def read(file):
    if hashlib.sha256(file.read_bytes()).hexdigest() != PDF:
        raise ValueError("Different catalog revision. Check the drawing and crop first.")
    with fitz.open(file) as doc:
        page = doc[56]
        if not page.search_for("706 X"):
            raise ValueError("Unexpected part")
        image, = [m for m in page.get_images() if m[2:4] == (1061,926)]
        mask = fitz.Pixmap(doc, image[0])
        if mask.n != 1 or mask.stride != 1061:
            raise ValueError("Expected a single-channel stencil")
        raw = mask.samples
    a = samples(raw, "in", 74,364,425)
    b = samples(raw, "out", 76,370,982)
    if (len(a),len(b)) != (267,273):
        raise ValueError("Check image polarity and stroke widths")
    results = []
    for error in (1,1.25,1.5,2):
        x,y = limits(a,error),limits(b,error)
        results.append({"pixelError": error, "angle": [angle(x[1],y[1]),angle(x[0],y[0])] if x and y else None})
    inlet,outlet = fit(a),fit(b)
    return {"source":"Charlotte Pipe DC-DWV, April 2026, p. 57, 706 X",
            "sha256": PDF, "inlet": inlet, "outlet": outlet,
            "outwardDegrees": angle(inlet["slope"],outlet["slope"]),
            "bounds": results}


if __name__=="__main__":
    print(json.dumps(read(Path(sys.argv[1])),indent=2,allow_nan=False))

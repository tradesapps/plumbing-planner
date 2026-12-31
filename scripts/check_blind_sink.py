"""Post-disclosure verification of #234. No solver imports or path search."""
import hashlib
import json
import math
from math import dist, isclose
from fractions import Fraction as F
from itertools import product
from pathlib import Path
import statistics
import subprocess
import sys
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
BASE = "f8e56419ccd969cbf74f00cc730f670ceeda4c27"
PREDICTED = "812a54299038043206ed4c195a252f25d20198a4"
DIAGNOSTIC = "4c5ddd3e5d98dc81082e20de8cc3d45fdecd276e"
ARTIFACT = "docs/blind-234/prediction.json"
PHOTOS = {
    "before109831.jpg": "d5d7e20d3659054417a7575998280f18b3658ae18fdfe4a670363607151c2a57",
    "w8JWB.jpg": "8a04f485b6731035f20f0fd04a9ef77bc9c9e7ffb2340643b373bf1a31ea0514",
    "wj4YA.jpg": "5fb043e682e53f2cbeba3051fa8220f3ff3f28fc28e675f04c0e293654abcccd",
}


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT)


def commitment():
    assert git("rev-parse", PREDICTED + "^").decode().strip() == BASE
    git("diff", "--exit-code", BASE, PREDICTED, "--", "src", "package.json", "package-lock.json")
    # Both the blind prediction and the original post-reveal diagnostic used
    # the frozen source. The new replay deliberately uses the current planner.
    git("diff", "--exit-code", BASE, DIAGNOSTIC, "--", "src", "package.json", "package-lock.json")
    git("diff", "--exit-code", PREDICTED, "--", ARTIFACT,
        "docs/blind-234/prediction.md", "scripts/blind-sink.ts")
    expected = git("show", PREDICTED + ":" + ARTIFACT)
    replay = subprocess.check_output(["node_modules/.bin/vite-node", "scripts/blind-sink.ts"], cwd=ROOT)
    assert expected == replay
    print("Frozen source at prediction and reveal confirmed. Current forecast byte-identical.", hashlib.sha256(expected).hexdigest())
    return json.loads(replay)


def arithmetic(result):
    # Require both inequalities to hold independently. Units of 1/48 inch.
    # 1/4 inch of fall per foot means a unit of fall per inch of plan.
    for idx, (wall, tee) in enumerate([(0, 0), (3, 0), (3, 3)]):
        n = passed = 0
        for arm, back, slope4, loss, deficit4 in product(
                (6, 12, 18, 24), (12, 24, 36), (1, 2, 4, 8), range(4), (1, 2, 3)):
            enough_at_wall = 48 * wall >= 12 * deficit4 + 48 * loss + arm
            enough_at_tee = 48 * (wall - tee) <= back * (slope4 - 1)
            n += 1
            passed += enough_at_wall and enough_at_tee
        row = result["tally"][idx]
        assert (row["total"], row["grade"], row["flag"]) == (n, passed, passed)
        a = result["reference"]["rows"][idx]
        for key, fall, plan in [("front", wall - F(1, 2), 12), ("wall", tee - wall + F(1, 2), 24)]:
            part = a[key]
            required = F(plan, 48)
            assert (part["actual"], part["required"], part["surplus"]) == (fall, required, fall - required)
        print(row["action"], passed, "/", n)
    turns = result["turns"]
    assert len(turns) == 2
    for i, r in enumerate(turns):
        p = r["points"]
        assert p[0] == dict(x=0, y=-2.75, z=13.75) and p[-1] == dict(x=-24, y=-3.5, z=1.75)
        vectors = [(b["x"] - a["x"], b["z"] - a["z"]) for a, b in zip(p, p[1:])]
        assert len(vectors) == i + 2
        for j, direction in enumerate(vectors):
            assert 48 * (p[j]["y"] - p[j+1]["y"]) + 1e-10 >= math.hypot(*direction)
        for (x, z), (u, v) in zip(vectors, vectors[1:]):
            assert (x*u + z*v) == (0 if not i else abs(x*v - z*u))
        assert r["fittings"][-1] == ["san-tee-reducing", "H-V", "pass"]
    print("Shared endpoints, plan angles and individual leg grades verified.")


def grouping():
    """Post-reveal stress test. Grade only. Verify every leg and aggregate independently."""
    replay = subprocess.check_output(["node_modules/.bin/vite-node", "scripts/blind-sink-grade.ts"], cwd=ROOT)
    *scenario_rows, turns = replay.splitlines()
    grid = set(product(((0, 0), (3, 0), (3, 3)), (6, 12, 18, 24), (12, 24, 36),
                       (F(1, 4), F(1, 2), 1, 2), range(4), (F(-1, 4), F(-1, 2), F(-3, 4))))
    counts = {pair: [0] * 4 for pair in [(0, 0), (3, 0), (3, 3)]}
    for line in scenario_rows:
        r = json.loads(line, parse_float=F)
        site = r["site"]
        e, t = key = site["entry"], site["tee"]
        a, b = site["arm"], site["left"]
        slope, cost, outlet = site["old"], site["loss"], site["outlet"]
        grid.remove((key, a, b, slope, cost, outlet))
        x = outlet - cost + e
        y = b * slope / F(12) + t - e
        legs_ok = x >= F(a, 48) and y >= F(b, 48)
        total_ok = x + y >= F(a + b, 48)
        for result, length, drop, ok in zip([*r["legs"], r["whole"]], [a, b, a+b], [x, y, x+y],
                                             [x >= F(a, 48), y >= F(b, 48), legs_ok], strict=True):
            margin = drop - F(length, 48)
            assert (result["plan"], result["drop"], result["surplus"]) == (length, drop, margin)
            assert result["rule"] == result["budget"] == ("pass" if ok else "fail")
        stop = r["whole"]["stop"]
        if legs_ok:
            assert stop is None
        else:
            segment = 1 if x < F(a, 48) else 2
            miss = F(a, 48) - x if segment == 1 else F(b, 48) - y
            assert (stop["section"], stop["shortfallIn"]) == (segment, miss)
        flags = (legs_ok, total_ok, total_ok and not legs_ok, total_ok and min(x, y) < 0)
        for j, flag in enumerate(flags):
            counts[key][j] += flag
    assert not grid
    assert list(counts.values()) == [[0, 156, 156, 156], [68, 156, 88, 60], [408, 500, 92, 74]]
    print("1,728 combined routes agree with separate legs. New passes / old passes / removed / uphill", counts)


    result = json.loads(turns)
    points = [[r[k] for k in "xyz"] for r in result["points"]]
    assert points[0] == [0, -.5, 12] and points[-1] == [-24, -2, 0]
    # Verify both angles via the cosine rule, independently of the roll calculation.
    for a, b, c in zip(points, points[1:], points[2:]):
        u, v = dist(a, b), dist(b, c)
        assert isclose(dist(a, c)**2, u*u + v*v + math.sqrt(2)*u*v, abs_tol=1e-9)
    projected = 0
    for a, b, leg in zip(points[:-1], points[1:], result["legs"], strict=True):
        length = math.hypot(b[0] - a[0], b[2] - a[2])
        projected += length
        assert isclose(a[1] - b[1] - length/48, leg["surplus"])
    assert isclose(1.5 - projected/48, result["whole"]["surplus"])
    assert result["legs"][-1]["rule"] == "fail" and result["legs"][-1]["drop"] < 0
    assert result["whole"]["budget"] == result["whole"]["rule"] == "fail"
    stop = result["whole"]["stop"]
    assert stop["section"] == 3 and isclose(stop["shortfallIn"], -result["legs"][-1]["surplus"])
    assert result["checks"] == [["dwv.slope", "fail", None],
                                ["dwv.fitting-direction", "pass", "eighth-bend"],
                                ["dwv.fitting-direction", "pass", "eighth-bend"],
                                ["dwv.fitting-direction", "pass", "san-tee-reducing"]]
    print("Two exact 45s. Section 3 rejected. Rise", -result["legs"][-1]["drop"], "shortfall", stop["shortfallIn"])


def archived(folder):
    def record(file, key):
        match = b'<row Id="' + key.encode() + b'"'
        with (folder / file).open("rb") as stream:
            return next(ET.fromstring(line).attrib for line in stream if match in line)

    first = record("PostHistory.xml", "276627")
    answer = record("Posts.xml", "110737")
    assert first["PostId"] == answer["ParentId"] == "109831"
    assert first["UserId"] == answer["OwnerUserId"] == "2513"
    assert first["PostHistoryTypeId"] == answer["PostTypeId"] == "2"
    assert first["CreationDate"] < answer["CreationDate"]
    for body, expected in [
        (first["Text"], "b34cc1d7e6517f2ea6129676e60f329e3808b6edae7621ac0b50fe3f7686245f"),
        (answer["Body"], "baa510e40328db7c18ca06ea89e974e47872a602b7bae23f7a8d0fa5edbb8a01"),
    ]:
        assert hashlib.sha256(body.encode()).hexdigest() == expected
    print("Verified same author, original revision and held answer.", first["CreationDate"], answer["CreationDate"])


def apparent_width(folder):
    from PIL import Image
    for name, digest in PHOTOS.items():
        assert hashlib.sha256((folder / name).read_bytes()).hexdigest() == digest
    # Post hoc sensitivity only. Pixel ratios are not measurements in inches.
    image = Image.open(folder / "wj4YA.jpg").convert("L")
    assert image.size == (3432, 2416)
    def span(values, threshold):
        xs = [i for i, a in enumerate(values) if a < threshold]
        return max(xs) - min(xs) + 1
    for threshold in (85, 100, 115, 130):
        branch = statistics.median(span([image.getpixel((x, y)) for y in range(1170, 1440)], threshold)
                                   for x in range(2150, 2271))
        upper, lower = [statistics.median(span([image.getpixel((x, y)) for x in range(2400, 2660)], threshold)
                                          for y in ys) for ys in [range(947, 1130), range(1620, 1711)]]
        print(f"Threshold {threshold}, branch {branch}, upper {upper}, lower {lower} px",
              f"ratios {branch/upper:.4f}, {branch/lower:.4f}")


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    arithmetic(commitment())
    grouping()
    if len(sys.argv) > 1:
        archived(Path(sys.argv[1]))
        apparent_width(Path(sys.argv[1]))
    else:
        print("Archive and photograph checks skipped. Supply the local evidence directory to run them.")

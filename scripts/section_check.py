"""Audit the connected trial exports and invariants across the saved controls."""
import json
import sys
from math import dist
from head_replay import check, pt


def inspect(packet):
    residual = check(packet)
    run = packet["extension"]
    section = packet["section"]
    assert not section["header"] and not packet["settings"]["header"]
    assert section["status"] == packet["upper"]["status"]
    lo, hi = map(pt, packet["upper"]["fixed"])
    assert lo[::2] == hi[::2] and hi[1] > lo[1]
    assert packet["upper"]["tie"]["part"] == "323" and run["name"] == "321"
    joint = section["join"]
    assert abs(dist(lo, hi) - 2*.687 - joint["exposed"]) < 1e-9
    assert section["stackStub"] == 7
    lowest = min(hi[1]-1.25, pt(packet["upper"]["tie"]["below"])[1]-8.5)
    assert abs(lowest - joint["highBottom"]) < 1e-9
    assert abs(lo[1] + 1.25 - joint["lowTop"]) < 1e-9
    assert joint["highBottom"] > joint["lowTop"]
    return residual


if __name__ == "__main__":
    data = json.load(sys.stdin if len(sys.argv) == 1 else open(sys.argv[1]))
    cases = [data] if isinstance(data, dict) else [r["packet"] for r in data if r["packet"]]
    assert all(r["upper"]["fixed"] == cases[0]["upper"]["fixed"] and
               r["cuts"] == cases[0]["cuts"] for r in cases)
    print(len(cases), "sections agree on the held pipe and drain cuts. Maximum residual", max(map(inspect, cases)))

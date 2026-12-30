"""Dynamo Python 3 node. IN[0] selects a single unconnected instance.
Returns a JSON string. Reads only. No transaction, file write or upload.
"""
import json
import math


def axes(fitting):
    family = fitting.Symbol.Family.Name
    key = "".join(ch for ch in family.upper() if ch.isalnum())
    if "706X" not in key or "ABS" not in key:
        raise ValueError("Select the Charlotte ABS 706-X family")
    ends = [c for c in fitting.MEPModel.ConnectorManager.Connectors
            if str(c.Domain)=="DomainPiping" and str(c.ConnectorType)=="End"]
    if len(ends)!=2:
        raise ValueError("Expected two physical piping ends")
    ports = []
    for end in ends:
        if end.IsConnected:
            raise ValueError("Use an isolated instance in a test model")
        if str(end.Shape)!="Round" or abs(end.Radius*24-2)>1e-6:
            raise ValueError("Expected 2 inch nominal round ports")
        v=end.CoordinateSystem.BasisZ
        n=math.sqrt(v.X*v.X+v.Y*v.Y+v.Z*v.Z)
        if not abs(n-1)<1e-8:
            raise ValueError("Expected connector unit axes")
        # Translate each ray separately to omit all project positions.
        ports.append({"start":[0,0,0],"out":[12*v.X/n,12*v.Y/n,12*v.Z/n]})
    return json.dumps({"kind":"revit","part":"ABS-706-X","sizeIn":2,
                       "ports":ports,"errorIn":0},allow_nan=False)


if "IN" in globals():
    OUT=axes(UnwrapElement(IN[0]))

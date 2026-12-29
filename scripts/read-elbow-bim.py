"""Read two specific Charlotte Pipe RFA tables. See docs/reach/bim.md."""
import hashlib
import io
import json
import math
from pathlib import Path
import struct
import sys
import xml.etree.ElementTree as ET
import zipfile
import zlib

import olefile


# Each digest pins one family, including the partition and gzip member offsets.
# Never interpret an unfamiliar RFA using the same layout.
FAMILIES = {
    "321": ("1926665cf45a0528447c4133399da58a6506fa4110ec86b2231a27a1f1a7ba2e",
            "30", 17893, 3953, ("ND", "POD", "PID", "HL", "A")),
    "324": ("4ceb79c165a9ceaa64ed47f93b639a9ff6766f3cf9f15f87ec81cc15dd28000c",
            "133", 19124, 3843, ("ND", "POD1", "PID1", "HL", "A")),
}


def field(name):
    return struct.pack("<I", len(name)) + name.encode("utf-16le")


def extract(model, path):
    digest, partition, start, angle_offset, columns = FAMILIES[model]
    with zipfile.ZipFile(path) as archive:
        member, = [m for m in archive.infolist() if m.filename.endswith(".rfa")]
        if member.file_size > 512 * 1024:
            raise ValueError("Unexpected RFA size")
        raw = archive.read(member)
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError(f"Unrecognized ABS-{model} revision. Check the family in Revit.")
    with olefile.OleFileIO(io.BytesIO(raw)) as family:
        atom = ET.fromstring(family.openstream("PartAtom").read())
        if atom.findtext(".//{*}Lookup_Table_Name") != "ABS-" + model:
            raise ValueError("Wrong lookup table")
        stream = family.openstream("Partitions/" + partition).read()
    data = zlib.decompress(stream[start:], wbits=31)  # one CRC-checked gzip member
    header = b"".join(field(k) + struct.pack("<II", 6, 0) for k in columns)
    if data.count(header) != 1:
        raise ValueError("Expected one dimension table header")
    table = data.index(header)
    # Saved family parameter, in radians. The angle is not a column in the table.
    angle = math.degrees(struct.unpack_from("<d", data, angle_offset)[0])
    # The five contiguous rows each contain a length-prefixed UTF-16 key
    # followed by five little-endian doubles. Verify every key against ND.
    cursor = data.index(field("1.5"), table + len(header))
    rows = {}
    for size in ("1.5", "2", "3", "4", "6"):
        if not data.startswith(field(size), cursor):
            raise ValueError("Unexpected nominal size sequence")
        cursor += len(field(size))
        values = struct.unpack_from("<5d", data, cursor)
        if not math.isclose(values[0], float(size), abs_tol=1e-10):
            raise ValueError("Size key and ND disagree")
        rows[size] = dict(zip(columns, (round(x, 10) for x in values)))
        cursor += 40
    return {
        "model": model,
        "rfa": member.filename,
        "sha256": digest,
        "updated": atom.findtext("{*}updated"),
        "savedAngleDegrees": round(angle, 10),
        "inches": rows["2"],
    }


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("Usage: python3 scripts/read-elbow-bim.py 321.zip 324.zip")
    print(json.dumps([extract(n, Path(p)) for n, p in zip(FAMILIES, sys.argv[1:])], indent=2))

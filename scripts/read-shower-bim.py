"""Read three pinned Charlotte ABS rows. Usage in docs/shower.md."""
import hashlib
import io
import json
from pathlib import Path
import struct
import sys
import xml.etree.ElementTree as ET
import zipfile
import zlib

import olefile


# Archive base name, lookup name, RFA digest, OLE partition, gzip offset, row offset,
# exact column names and key for the size used in the floor shower.
ROWS = [
    ("706X", "ABS-706-X", "6873e7def64d4f5465ffe5ce568032ab29c740d044945709fd08af35313767ac",
     135, 19292, 14485, "ND POD PID A B HL C", "2"),
    ("601", "ABS-601", "945ca99d3349ab84024b4e13ba39303e012e571f0f8450ae0b284af30cc2450b",
     44, 20078, 17137, "ND1 ND2 ND3 POD1 PID1 POD2 PID2 POD3 PID3 A B HL HL1 HL2 C", "3x3x2"),
    ("321", "ABS-321", "1926665cf45a0528447c4133399da58a6506fa4110ec86b2231a27a1f1a7ba2e",
     30, 17893, 12501, "ND POD PID HL A", "1.5"),
]


def field(name):
    return struct.pack("<I", len(name)) + name.encode("utf-16le")


def read(directory, filename, table, digest, partition, offset, row_offset, header, key):
    with zipfile.ZipFile(directory / (filename + ".zip")) as source:
        member, = [m for m in source.infolist() if m.filename.endswith(".rfa")]
        if member.file_size > 1024 * 1024:
            raise ValueError("Unexpected archive size")
        raw = source.read(member)
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError(f"Different revision of {table}. Check the table in Revit.")
    with olefile.OleFileIO(io.BytesIO(raw)) as family:
        atom = ET.fromstring(family.openstream("PartAtom").read())
        if atom.findtext(".//{*}Lookup_Table_Name") != table:
            raise ValueError("Unexpected model")
        stream = family.openstream(f"Partitions/{partition}").read()
    payload = zlib.decompress(stream[offset:], 31)
    columns = header.split()
    marker = b"".join(field(k) + struct.pack("<II", 6, 0) for k in columns)
    if payload.count(marker) != 1:
        raise ValueError("Unexpected column definitions")
    start = payload.index(marker) + len(marker)
    dims = [float(s) for s in key.split("x")]
    if row_offset < start or not payload.startswith(field(key), row_offset):
        raise ValueError("Unexpected row label")
    pos = row_offset + len(field(key))
    data = struct.unpack_from(f"<{len(columns)}d", payload, pos)
    if [round(v, 10) for v in data[:len(dims)]] != dims:
        raise ValueError("Wrong nominal diameter")
    return {
        "file": member.filename,
        "sha256": digest,
        "author": atom.findtext(".//{*}SmartBIM_Object_Created_By"),
        "manufacturer": atom.findtext(".//{*}Manufacturer"),
        "updated": atom.findtext("{*}updated"),
        "table": table,
        "size": key,
        "row": {k: round(x, 10) for k, x in zip(columns, data)},
    }


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 scripts/read-shower-bim.py DIRECTORY_WITH_ZIPS")
    print(json.dumps({r[0]: read(Path(sys.argv[1]), *r) for r in ROWS},
                     indent=2, allow_nan=False))

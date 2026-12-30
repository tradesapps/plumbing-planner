"""Check the five pinned PVC family revisions and emit only the project size rows."""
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

# Product ID, .rfa SHA-256, OLE partition, gzip offset, size row offset,
# column header, key, next row key.  No offsets apply to other revisions.
ROWS = {
    "300": ("6d033ad9-1df1-49f2-852c-1fda18186356",
            "15f9018b184b5737acddea5cb23cb91b05bbc52b430651f067ff35e976942ba9",
            0, 159830, 53231, "ND,POD,PID,Hub Length,A", "2", "3"),
    "304": ("43fa57c8-8422-4f75-b956-243987de765f",
            "0c2060ed3d7d9bb1a382e3df213886e52c83f09868138cf234af3dee393377ca",
            25, 18671, 12747, "ND,POD1,PID1,HL,A", "2", "3"),
    "321": ("f70d0583-5c29-4291-9dfd-80b8fa9d3927",
            "0c0c499e0e3bbede341ccd87cd7d1814b9805c1524818861ead8c32e6ac0363a",
            0, 144901, 21629, "ND,POD,PID,HL,A", "2", "3"),
    "401": ("0c26fc2d-6cc5-4f3a-8702-7eb6c4f03d8f",
            "df3ec5f9ba0292577793a4e76cae3655b3f7c8c01300038b6fb4ff961698f49c",
            117, 19827, 17127, "ND1,ND2,ND3,POD1,PID1,POD2,PID2,POD3,PID3,A,B,HL,HL1,HL2,C",
            "2x2x1.5", "3x3x1.5"),
    "601": ("083cd9c5-01e3-403d-8040-10de12fa09ff",
            "b5329e9e7fc9d8c4b2416d1250fbb2bc00ddb1fb8e1c8f3d88177892ceff7be6",
            74, 22572, 18795, "ND1,ND2,ND3,POD1,PID1,POD2,PID2,POD3,PID3,A,B,C",
            "3x3x2", "4x4x1.5"),
}


def field(s):
    return struct.pack("<I", len(s)) + s.encode("utf-16le")


def read(folder, part):
    product, digest, partition, offset, start, header, key, neighbor = ROWS[part]
    with zipfile.ZipFile(folder / (part + ".zip")) as archive:
        item, = [m for m in archive.infolist() if m.filename.endswith(".rfa")]
        if item.file_size > 2_000_000:
            raise ValueError("Unexpected family size")
        raw = archive.read(item)
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError(f"Different revision of PVC-{part}. Verify in Revit.")
    with olefile.OleFileIO(io.BytesIO(raw)) as family:
        atom = ET.fromstring(family.openstream("PartAtom").read())
        if atom.findtext(".//{*}Lookup_Table_Name") != "PVC-" + part:
            raise ValueError("Unexpected lookup")
        data = zlib.decompress(family.openstream(f"Partitions/{partition}").read()[offset:], 31)
    version = atom.findtext(".//{*}product-version")
    units = {"2017": struct.pack("<II", 6, 0),
             "2022": field("autodesk.spec.aec:length-2.0.0") +
                     field("autodesk.unit.unit:inches-1.0.1")}[version]
    names = header.split(",")
    marker = b"".join(field(k) + units for k in names)
    if data[:start].count(marker) != 1 or not data.startswith(field(key), start):
        raise ValueError("Wrong column header or size label")
    pos = start + len(field(key))
    if not data.startswith(field(neighbor), pos + 8 * len(names)):
        raise ValueError("Wrong row width")
    values = struct.unpack_from(f"<{len(names)}d", data, pos)
    numbers = [float(k) for k in key.split("x")]
    if [round(x, 10) for x in values[:len(numbers)]] != numbers:
        raise ValueError("Wrong size")
    return {
        "url": "https://charlottepipe.archbase.io/products/" + product,
        "sha256": digest,
        "file": item.filename,
        "version": version,
        "updated": atom.findtext("{*}updated"),
        "author": atom.findtext(".//{*}SmartBIM_Object_Created_By"),
        "manufacturer": atom.findtext(".//{*}Manufacturer"),
        "size": key,
        "row": dict(zip(names, (round(x, 12) for x in values))),
    }


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 scripts/read-paired-bim.py DIRECTORY_WITH_ZIPS")
    print(json.dumps({k: read(Path(sys.argv[1]), k) for k in ROWS}, indent=2, allow_nan=False))

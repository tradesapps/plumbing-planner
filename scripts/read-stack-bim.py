"""Check pinned ABS family revisions and emit only the project size rows."""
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
    "300": ("0be9abb5-9846-4421-a4a7-a66d754e5eb6",
            "916f1f085c1fb43730010634920eaa64195c46236d1ec4719b23bcc326aa2714",
            2, 148623, 21263, "ND,POD,PID,Hub Length,A", "2", "3"),
    "304": ("32e332f9-915e-4503-b4ae-7c0a111d86b7",
            "b07389771e8f5840d725970a834342ce9f05b6581cb53359b65fe9317343d726",
            40, 18727, 12843, "ND,POD,PID,HL,A", "2", "3"),
    "400": ("11ad763f-deeb-43a9-a570-fb887d4e9468",
            "e178f4d392668bc903f059ba43ce3c1604ac9d6f95a858fd243c4ecff2fa22d6",
            113, 19379, 13667, "ND,POD,PID,A,HL,B", "2", "3"),
    "600": ("a56fb8be-a020-4c1e-8a07-e3736276ff74",
            "1e3701b4a9df47668244fe6aff71f0d8ae3304eee1d45943e1f97ad04f930b60",
            95, 19697, 14619, "ND,POD,PID,A,B,HL,C", "2", "3"),
    "601": ("0c705438-6ce9-4e73-84bc-c4dc5756c4ea",
            "945ca99d3349ab84024b4e13ba39303e012e571f0f8450ae0b284af30cc2450b",
            44, 20078, 17137, "ND1,ND2,ND3,POD1,PID1,POD2,PID2,POD3,PID3,A,B,HL,HL1,HL2,C",
            "3x3x2", "4x4x1.5"),
}


STREET = {
    "326": ("cfe460d0-1beb-4817-ba08-f92ba06fd028",
            "75975a95738bbd2a6e2fbad1ddc646045d6d7f67d963932784ce61cd280ac583",
            79, 19487, 14043, "ND,POD,PID,HL,A,B", "2", "3"),
    "319": ("493f9c11-f76e-468a-b2bd-ecb1bc0e133f",
            "1dbb52c3ca52979a39f7a17e742b8b342bdd6991ed471057b1edc9e49b6569ec",
            40, 18992, 13359, "ND,POD,HL,PID,A", "2", "3"),
    "323": ("57c36662-5e99-44a2-ad7f-c915857fd885",
            "2ba4ea966bae5b1fb9b3db24b19648c584f18c93b0752dba7e3afaff16083941",
            29, 17998, 13487, "ND,POD,PID,A,HL,B", "2", "3"),
    "320": ("039f6784-f7f4-41fc-97f2-ace78ad685b8",
            "7dc5b72a6819349bc33834beafdaaa960d84e084ea401d5e5801996e5fe40147",
            117, 18927, 14717, "ND,POD,PID,HL,A,B", "2", "3"),
    "324": ("c6f9a127-e41f-4182-9442-e8f3f6a012c5",
            "4ceb79c165a9ceaa64ed47f93b639a9ff6766f3cf9f15f87ec81cc15dd28000c",
            133, 19124, 14259, "ND,POD1,PID1,HL,A", "2", "3"),
}


def field(s):
    return struct.pack("<I", len(s)) + s.encode("utf-16le")


def read(folder, part, rows=ROWS):
    product, digest, partition, offset, start, header, key, neighbor = rows[part]
    with zipfile.ZipFile(folder / (part + ".zip")) as archive:
        item, = [m for m in archive.infolist() if m.filename.endswith(".rfa")]
        if item.file_size > 2_000_000:
            raise ValueError("Unexpected family size")
        raw = archive.read(item)
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError(f"Different revision of ABS-{part}. Verify in Revit.")
    with olefile.OleFileIO(io.BytesIO(raw)) as family:
        atom = ET.fromstring(family.openstream("PartAtom").read())
        if atom.findtext(".//{*}Lookup_Table_Name") != "ABS-" + part:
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
    if len(sys.argv) != 2 and not (len(sys.argv) == 3 and sys.argv[2] == "--street"):
        sys.exit("Usage: python3 scripts/read-stack-bim.py DIRECTORY_WITH_ZIPS [--street]")
    selected = STREET if len(sys.argv) == 3 else ROWS
    print(json.dumps({k: read(Path(sys.argv[1]), k, selected) for k in selected}, indent=2, allow_nan=False))

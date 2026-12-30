"""Read the 1½ inch rows just before the pinned 2 inch ABS elbow rows."""
import json
from pathlib import Path
import runpy
import sys

if len(sys.argv) != 2:
    sys.exit("Usage: python3 scripts/read-riser-bim.py DIRECTORY_WITH_ZIPS")

reader = runpy.run_path(str(Path(__file__).with_name("read-stack-bim.py")))
rows = {}
for number in ("324", "326"):
    meta = reader["STREET"][number]
    start = meta[4] - len(reader["field"]("1.5")) - 8*len(meta[5].split(","))
    index = {number: (*meta[:4], start, meta[5], "1.5", "2")}
    rows[number] = reader["read"](Path(sys.argv[1]), number, index)
print(json.dumps(rows, indent=2))

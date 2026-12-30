"""Read 601 and 323 stop dimensions from pinned Charlotte Pipe archives."""
import json
from pathlib import Path
import runpy
import sys

if len(sys.argv)!=2:
    sys.exit("Usage: python3 scripts/read-tie-bim.py DIRECTORY_WITH_ZIPS")
folder=Path(sys.argv[1])
shower=runpy.run_path(str(Path(__file__).with_name("read-shower-bim.py")))
wye=list(shower["ROWS"][1])
wye[5]=16861
wye[7]="2x2x1.5"
street=runpy.run_path(str(Path(__file__).with_name("read-stack-bim.py")))
meta=street["STREET"]["323"]
index={"323":(*meta[:4],13429,meta[5],"1.5","2")}
print(json.dumps({"601":shower["read"](folder,*wye),"323":street["read"](folder,"323",index)},indent=2))

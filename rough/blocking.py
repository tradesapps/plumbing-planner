"""Compare stations on a graded collector without altering the saved job."""
from search import BATH, CASES, search
from math import hypot
import json

def clearance(station, center, board, rise=1.5, width=3.5, grade=1/48):
    # Straight +Y continuation through the full board, including the far edge.
    bottom = center - (board + width/2 - station)*grade - 1.75*hypot(1,grade)
    return bottom - (-9.25 + rise)

if __name__ == '__main__':
    rows=[]
    for station,z in [(72,-5.25),(96,-5.25),(96,-5.75),(96,-5.70)]:
        job=dict(BATH,outlet=(54,station,z))
        cases=[]
        for spacing,offset in CASES:
            result=search(job,spacing,offset)
            cases.append(dict(spacing=spacing,offset=offset,
                              rough=result['counts']['pass'],types=list(result['best'])))
        for board in sorted(set([72,station])):
            gap=clearance(station,z,board)
            rows.append(dict(station=station,center=z,board=board,gap=gap,
                             meets_allowance=gap>=.25,before_board_check=cases))
            print(station,z,board,round(gap,4),[r['rough'] for r in cases],flush=True)
        with open('blocking-results.json','w') as file:
            json.dump(rows,file,indent=2)

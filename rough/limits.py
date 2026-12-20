"""Necessary conditions for graded parallel feeds into a 45° wye. Inches."""
from math import asin, atan, cos, degrees, hypot, radians, sin, sqrt

def window(job, length, grade, minimum, shift=0):
    """Axial limits before considering obstacles. None means no possible roll."""
    norm = hypot(1, grade)
    floor_angle = max(atan(grade), radians(minimum))
    low = sqrt(2)*norm*sin(floor_angle) - grade
    # Project the fall along the additional plan length of the diagonal.
    tilt = grade*(sqrt(2)-1)
    extra = abs(shift)*tilt*norm/sqrt(1-tilt**2)
    _,station,z = job['outlet']
    available = -z - grade*station - job.get('envelope_od',2.875)/2 - extra
    high = available*sqrt(2)/(length*norm)
    if low>1+1e-10 or high < low-1e-10:
        return None
    return degrees(asin(min(1,low))),degrees(asin(min(1,high)))

def exclude(job,length,grade,minimum,angle,side,shift):
    limits = window(job,length,grade,minimum,shift)
    # Keep candidates near tolerances for the coordinate checker.
    eps = 1e-7
    if limits is None or not limits[0]-eps <= angle <= limits[1]+eps:
        return 'vertical window'
    x = job['outlet'][0]+side*length*cos(radians(angle))/sqrt(2)
    drop = x+shift
    radius = job.get('envelope_od',2.875)/2
    left,right = job['bay']
    if min(min(x,drop)-left,right-max(x,drop)) < radius+.75-eps:
        return 'joist'
    spacing = job['stud']
    relative = drop-job.get('stud_origin',0)
    if abs(relative-round(relative/spacing)*spacing) < radius+.75-eps:
        return 'stud'
    return None

"""Photo-informed underfloor trials. All structural inputs remain fixed."""
import json
from blocking import clearance
from crossing import BOARD, RUN, search
from offsets import downstream_offset
from rolled import JOB
from compare_connections import suggested
from variants import preflight, vary

STUB = .25
DRAIN = [.5, .75, 1, 1.25, 1.5, 1.75, 2, 3]
VENT = list(range(30, 45))


def trial(label, *, lower=DRAIN, upper=VENT, size=1.5, pad=.156, start=0,
          bend=45, job=JOB, offset=None):
    config = dict(label=label, drain_rolls=lower, vent_rolls=upper,
                  upper_size=size, radial_allowance=pad, job=job)
    ties = (26, 46)
    # The real outlet depth controls clearance at the board. The equivalent
    # upstream line is shallower by the extra fall on the diagonal.
    if offset:
        new_x, turn = offset
        target, tail = downstream_offset(job, new_x, turn, 70, ties[1], RUN[2][1], STUB, pad)
        config.update(alternate_outlet_x=new_x, outlet_bend=turn, requires_approval=True)
        if not tail:
            return dict(config, blocked=target, best=None)
        config.update(tail=tail, upstream_job=target)
    else:
        target = job
    board = clearance(*job['outlet'][1:], BOARD)
    if board < .25:
        return dict(config, blocked='blocking', board=board, best=None)
    row = search(target, lower, upper, pad, STUB, size,
                 starts=(start,), bends=(bend,), ties=ties)
    row['board'] = board
    return dict(config, **row)


def trials():
    yield trial('Two 2-inch lines', lower=[31.4, 32], upper=[31.4, 32], size=2, pad=.25)
    yield trial('Earlier drain roll', lower=[31.4, 32])
    yield trial('Bare pipes', pad=0)
    yield trial('Turned sweeps + 45')
    yield trial('Paired 45', start=5)
    yield trial('Paired 22.5', start=5, bend=22.5)
    yield trial('Large envelope', pad=.25)
    yield trial('Steep vent', upper=[80, 85, 89])
    for turn in (22.5, 45):
        yield trial(f'4-inch outlet shift / {turn}', offset=(50, turn))
    for shift in (-1, 1):
        yield trial(f'Studs {shift:+}', job=vary('', '', studs=shift)['job'])
        yield trial(f'Joists {shift:+}', job=vary('', '', grid=shift)['job'])


def choices():
    centered = vary('', '', lav=-2)['job']
    option = suggested(centered)
    return dict(centered_x=centered['wall'][1][0], conflict=preflight(centered),
                wall_mount_option=suggested(centered, wall_mounted=True),
                movable_option={k: option[k] for k in ('port', 'dx', 'requires_approval')},
                fixed_board=BOARD,
                hypothetical_board_gaps={y: clearance(*JOB['outlet'][1:], y) for y in (90, 96, 102)})


if __name__ == '__main__':
    rows = []
    for r in trials():
        rows.append(r)
        best = r['best']
        print(r['label'], (round(best['pipe_gap'], 5), round(best['top_gap'], 5))
              if best else r.get('blocked', 'no sample'), flush=True)
    with open('crossing.json', 'w') as f:
        json.dump(dict(trials=rows, choices=choices()), f, indent=2)

from copy import deepcopy
from math import dist
from unittest import TestCase
import json

from crossing import cross_check, intersection, rise_budget, search
from offsets import dimensions, inspect_offset
from photo_study import choices, trial, trials
from rolled import JOB


class OffsetTests(TestCase):
    def test_pair_minimum_includes_faces_and_stub(self):
        for size in (1.5, 2, 3):
            for turn in (22.5, 45):
                minimum = dimensions(size, turn, 8, stub=.25)['minimum']
                self.assertIsNone(dimensions(size, turn, minimum-.001, stub=.25))
                self.assertAlmostEqual(dimensions(size, turn, -minimum, stub=.25)['spare'], 0)
        self.assertIsNone(dimensions(3, 45, 1, stub=.25))
        self.assertIsNotNone(dimensions(3, 22.5, 1, stub=.25))
        self.assertIsNone(dimensions(2, 45, 3, stub=.25, rotated=True))

    def test_no_touching_or_parallel(self):
        a, b = (0, 0, -3), (2, 2, -4)
        self.assertIsNone(intersection(a, b, (0, 4, -1), (2, 2, -2)))
        self.assertIsNone(intersection(a, b, (0, 1, -1), (2, 3, -2)))
        self.assertEqual(intersection(a, b, (2, 0, -1), (0, 2, -2)), (1, 1, -3.5, -1.5))

    def test_jog_limits(self):
        self.assertEqual(trial('', offset=(53, 45))['blocked'], 'offset too short')
        self.assertEqual(trial('', offset=(58, 22.5))['blocked'], 'offset hits joist')


class CrossingTests(TestCase):
    def test_budget_and_board(self):
        self.assertIsNone(rise_budget(JOB, 1.5, .25, .25)['max_roll'])
        self.assertAlmostEqual(rise_budget(JOB, 1.5, .156, .25)['max_roll'], 1.8276, places=4)
        self.assertEqual(search(JOB, [30], [34])['blocked'], 'vertical budget')
        deeper = dict(JOB, outlet=(54, 96, -5.75))
        self.assertEqual(trial('', job=deeper, offset=(50, 45))['blocked'], 'blocking')
        self.assertEqual(search(JOB, [.5], [34], ties=(20, 46))['blocked'], 'run spacing')

    def test_replay_and_faults(self):
        r = trial('', lower=[.5], upper=[34])
        a, b = r['best']['lower'], r['best']['upper']
        self.assertEqual(cross_check(JOB, a, b, .156, .25)[0], 'pass')
        self.assertNotEqual(cross_check(JOB, a, b, .25, .25)[0], 'pass')
        self.assertEqual(cross_check(JOB, a, dict(b, roll=35), .156, .25)[0], 'rotation')
        moved = deepcopy(a)
        moved['path'][-1] = (55, 46, -4.66)
        self.assertEqual(cross_check(JOB, moved, b, .156, .25)[0], 'disconnected')
        self.assertFalse(inspect_offset(a['path'][:-1], 2, 22.5))
        self.assertEqual(cross_check(dict(JOB, stud_origin=-1), a, b, .156, .25)[0], 'stud')

    def test_fixed_center_and_alternates(self):
        c = choices()
        self.assertEqual(c['conflict'], 'lavatory port hits stud')
        self.assertIsNone(c['wall_mount_option'])
        self.assertTrue(c['movable_option']['requires_approval'])
        self.assertEqual(c['fixed_board'], 96)

    def test_serialized_trials(self):
        original = deepcopy(JOB)
        misses = set()
        for row in json.loads(json.dumps(list(trials()))):
            plan = row['best']
            if not plan:
                misses.add(row['label'])
                continue
            source = row.get('upstream_job', row['job'])
            why, replay = cross_check(source, plan['lower'], plan['upper'],
                                      row['radial_allowance'], row['stub'])
            self.assertEqual(why, 'pass')
            self.assertAlmostEqual(plan['pipe_gap'], replay['pipe_gap'])
            self.assertAlmostEqual(plan['top_gap'], replay['top_gap'])
            self.assertEqual(plan['upper']['size'], 1.5)
            self.assertLess(plan['crossing'][2], plan['crossing'][3])
            self.assertAlmostEqual(row['board'], .263162, places=5)
            if 'tail' in row:
                ps = row['tail']['path']
                self.assertEqual(ps[0], plan['lower']['path'][-1])
                self.assertEqual(ps[-1], [50, 96, -5.7])
                for u, v in zip(ps, ps[1:]):
                    self.assertAlmostEqual(dist(u[:2], v[:2]), 48*(u[2]-v[2]))
        self.assertEqual(misses, {'Two 2-inch lines', 'Earlier drain roll',
                                  'Large envelope', 'Steep vent'})
        self.assertEqual(JOB, original)

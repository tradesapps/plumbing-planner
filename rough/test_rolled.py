import unittest
from copy import deepcopy

from rolled import JOB, solve, bounds
from roll_check import audit


class TightWall(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.case = solve(JOB,[31.4],'street')['best']

    def test_only_eligible_wet_path(self):
        runs = self.case['runs']
        self.assertEqual(audit(JOB,runs,'street')[0], 'pass')
        self.assertEqual(audit(dict(JOB,wet_index=0),runs,'street')[0], 'wet order')
        self.assertNotEqual(audit(JOB,[r for r in runs if r[0]!='external vent'],'street')[0], 'pass')
        self.assertNotEqual(audit(JOB,[r for r in runs if r[0]!='stack'],'street')[0], 'pass')

    def test_measured_angles_and_fixed_controls(self):
        m = self.case['metrics']
        self.assertAlmostEqual(m['entry'][1],22.52321,4)
        self.assertAlmostEqual(m['roll'][1],31.4)
        for roll,reason in [(0,'entry'),(30,'entry'),(33,'ceiling'),(45,'ceiling')]:
            self.assertEqual(set(solve(JOB,[roll],'street')['counts']),{reason})
        self.assertIsNone(solve(JOB,[31.4],'street',allow_shift=False)['best'])
        self.assertIsNone(solve(JOB,[31.4],'hub')['best'])
        low,high = bounds(JOB,'hub')
        self.assertGreater(low,high)

    def test_distorted_wye_and_short_lead(self):
        runs = deepcopy(self.case['runs'])
        self.assertEqual(audit(JOB,runs,'hub')[0],'branch takeoff')
        ps = next(ps for k,_,ps in runs if k=='branch')
        x,y,z = ps[-2]
        ps[-2] = (x+.05,y,z)
        self.assertEqual(audit(JOB,runs,'street')[0],'wye angle')

    def test_depth_band_for_selected_layout(self):
        lo,hi = self.case['metrics']['depth_band']
        for depth,expected in [(lo-.001,'ceiling'),(lo+.001,'pass'),
                               (hi-.001,'pass'),(hi+.001,'blocking')]:
            job = dict(JOB,outlet=(54,96,-depth))
            rows = solve(job,[31.4],'street')
            if expected=='pass':
                self.assertIsNotNone(rows['best'])
            else:
                self.assertIsNone(rows['best'])
                self.assertIn(expected,rows['counts'])

    def test_33_depends_on_envelope(self):
        optimistic = dict(JOB,envelope_od=2.682)
        self.assertIsNotNone(solve(optimistic,[33],'street')['best'])
        self.assertIsNone(solve(optimistic,[33],'hub')['best'])
        self.assertIsNone(solve(JOB,[33],'street')['best'])

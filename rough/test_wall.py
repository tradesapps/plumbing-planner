"""Geometry and failed-rule regressions for the continuous wall study."""
import json
import unittest

from wall import benchmark, relation, solve
from wall_check import audit_wall
from wall_study import bounds


class WallTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.job = benchmark()
        cls.open = solve(cls.job)
        cls.route = cls.open['results']['shared']['dry above']

    def setUp(self):
        self.runs = json.loads(json.dumps(self.route['runs']))
        self.paths = {n:p for n,_,p in self.runs}

    def replay(self):
        return audit_wall(self.job, self.runs)[0]

    def test_unpinned_replay(self):
        self.assertFalse(any(self.open['pins'].values()))
        self.assertEqual(self.replay(), 'connected')
        m = self.route['metrics']
        self.assertEqual(m['strict_status'], 'rejected')
        self.assertCountEqual(m['conflicts'], ['dry entry','feed0 entry','low vent offset','stud bore'])
        self.assertEqual(len(m['taps']), 4)
        self.assertEqual(m['vents']['wc'], ['main','dry','return','header','stack'])
        for name in ('arm0','arm1'):
            self.assertEqual(m['drains'][name], [name,'drop0','feed0','main'])
        self.assertGreater(min(m['gap'],m['top'],m['board']-.25), 0)
        self.assertGreater(self.route['crossing'][3], self.route['crossing'][2])
        self.assertEqual(self.paths['arm0'][-1], self.paths['drop0'][1])
        self.assertEqual(self.paths['arm1'][-1], self.paths['drop0'][0])
        self.assertGreater(max(h['excess'] for h in m['bores']), .4)
        roll=m['entries']['dry']['roll']
        self.assertAlmostEqual(roll*2, round(roll*2))
        self.assertLess(m['entries']['dry']['entry'], self.job['vent_entry'])

    def test_separate_needs_eligible_air_path(self):
        route = self.open['results']['separate']['uncrossed']
        self.assertEqual(route['wet'], 1)
        self.assertEqual(route['metrics']['vents']['wc'][:3], ['main','feed1','drop1'])
        self.assertEqual(route['metrics']['conflicts'], ['stud bore'])
        job = benchmark(eligible=[False,False])
        self.assertEqual(audit_wall(job,route['runs'])[0], 'ineligible vent path')
        self.assertFalse(solve(job,family='separate')['results']['separate'])

    def test_guided_and_alternative(self):
        guided = solve(self.job,family='shared',crossing='dry above',ties=(26,46))
        self.assertEqual(guided['results']['shared']['dry above']['ties'], (26,46))
        trial = solve(benchmark(external=86),family='shared')
        self.assertIn('uncrossed',trial['results']['shared'])

    def test_bounds_and_budget(self):
        wide = benchmark(pad=.25)
        self.assertAlmostEqual(bounds(wide)['crossing']['room'], -.1375)
        self.assertGreater(bounds(self.job)['dry_shortfall'], 1)
        trial = solve(wide,family='shared',crossing='dry above')
        self.assertEqual(trial['counts']['shared']['insufficient crossing depth'], 1)
        trial = solve(self.job,family='shared',pair_limit=1,crossing='dry above')
        self.assertEqual(trial['counts']['shared']['budget exhausted'], 1)
        with self.assertRaises(ValueError):
            solve(self.job,family='separate',crossing='dry above')

    def test_ports_stay_fixed(self):
        job = benchmark(wall=[(24,10,2.375),(64,24,1.9)])
        self.assertEqual(solve(job)['blocked'], 'lavatory port hits stud')
        self.assertEqual(job['wall'][1][0],64)
        self.assertEqual(solve(benchmark(floor=(70,16,3.5)))['blocked'], 'crossing exceeds bore limit')
        job = benchmark(wall=[(24,24,2.375),(66,24,1.9)])
        self.assertEqual(solve(job,family='shared')['counts']['shared']['tee spacing'],1)
        self.assertEqual(solve(benchmark(outlet=(54,96,-5.75)))['blocked'], 'blocking')

    def test_straight_riser(self):
        trial = solve(self.job,family='shared',straight=True)
        self.assertEqual(trial['counts']['shared']['straight riser intersects arm'],1)
        # The updated route reaches a header-spacing violation first. The
        # independent collision screen is covered by the generic checker tests.
        p = self.paths
        x = p['dry'][0][0]
        p['header'].remove(p['return'][-1])
        end = [x,0,60-abs(x-70)/48]
        p['header'].insert(1,end)
        p['return'][:] = [p['return'][0],end]
        status,m = audit_wall(self.job,self.runs)
        self.assertEqual(status,'header spacing')

    def test_disconnected_air(self):
        self.paths['external'][-1][2] -= 1
        self.assertEqual(self.replay(),'vent disconnected')

    def test_bad_grade(self):
        self.paths['arm0'][1][2] += .05
        self.paths['air0'][0][2] += .05
        self.assertEqual(self.replay(),'grade')

    def test_wrong_service_size(self):
        next(r for r in self.runs if r[0]=='return')[1] = 2
        self.assertEqual(self.replay(),'pipe size')

    def test_bad_tee(self):
        self.paths['drop0'][0][2] = self.paths['drop0'][1][2]+5
        self.paths['arm1'][-1][:] = self.paths['drop0'][0]
        self.paths['air1'][0][:] = self.paths['drop0'][0]
        self.assertEqual(self.replay(),'tee spacing')

    def test_mirror(self):
        job = benchmark(wall=[(-24,10,2.375),(-66,24,1.9)], bay=(-59,-43),
                        wall_edges=(-144,0), floor=(-54,16,3.5), outlet=(-54,96,-5.70),
                        external=-70, stack=-52)
        for _,_,ps in self.runs:
            for point in ps:
                point[0] *= -1
        status,m = audit_wall(job,self.runs)
        self.assertEqual(status,'connected')
        self.assertAlmostEqual(m['gap'], self.route['metrics']['gap'])
        self.assertIn('dry above',solve(job,family='shared')['results']['shared'])

    def test_bend_crossing_or_touch(self):
        a = [(0,0,-3),(1,1,-3),(2,2,-3)]
        b = [(1,0,-1),(1,2,-1)]
        self.assertEqual(relation(a,b), ('second above',(1,1,-3,-1)))
        a[-1] = (0,2,-3)
        self.assertEqual(relation(a,b), ('uncrossed',None))


if __name__=='__main__':
    unittest.main()

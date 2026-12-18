from unittest import TestCase
from benchmark_limits import benchmark
from limits import window
from rolled import JOB, LENGTH, G, solve
from wet_sweep import sweep


class Bounds(TestCase):
    def test_identical_layouts(self):
        report = benchmark([30,31.4,31.8,32,33],'street',22.5)
        self.assertGreater(report['filtered']['survivors'],0)
        self.assertLess(report['filtered']['audits'],report['raw']['audits'])

    def test_offset_cost_and_hub(self):
        self.assertIsNone(window(JOB,LENGTH['hub'],G,22.5))
        direct = window(JOB,LENGTH['street'],G,22.5)
        offset = window(JOB,LENGTH['street'],G,22.5,-4.75)
        self.assertAlmostEqual(offset[0],direct[0])
        self.assertLess(offset[1],direct[1])

    def test_one_angle_changes(self):
        seed = solve(JOB,[31.4],'street',prune=True)['best']
        rows = sweep(seed)
        self.assertEqual([r['roll'] for r in rows if r['status']=='pass'],
                         [i/10 for i in range(248,327)])
        self.assertEqual(rows[247]['status'],'stud')
        self.assertEqual(rows[327]['status'],'ceiling')
        self.assertLess(rows[300]['metrics']['entry'][1],22.5)

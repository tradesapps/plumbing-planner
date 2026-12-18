import unittest
from search import BATH, search, build
from verify import check, distance

class Rough(unittest.TestCase):
    def test_mirror(self):
        mirrored=dict(BATH,wall=[(-66,24,1.9),(-24,24,2.375)],floor=(-54,16,3.5),
                      outlet=(-54,72,-5.25),external=-70,stack=-52)
        a=search(BATH,16,-5)
        b=search(mirrored,16,5)
        self.assertEqual(a['counts']['pass'], b['counts']['pass'])
        self.assertIn('separate/dry/straight',a['best'])
        self.assertEqual({k:r['score'] for k,r in a['best'].items()},
                         {k:r['score'] for k,r in b['best'].items()})

    def test_crossing(self):
        self.assertEqual(distance((0,0,0),(2,0,0),(1,-1,0),(1,1,0)),0)

    def test_reject_invalid(self):
        runs=build(BATH,(51,57),54,(51,57),54)
        def verdict(rows):
            return check(BATH,rows,43,59)[0]
        self.assertEqual(verdict(runs),'pass')
        for missing in ('return vent','external vent','collector','stack'):
            self.assertNotEqual(verdict([r for r in runs if r[0]!=missing]),'pass')
        self.assertEqual(verdict(runs+[('arm',2,((0,0,10),(10,0,10)))]),'slope')
        self.assertEqual(verdict(runs+[('riser',2,((51.25,0,5),(51.25,0,10)))]),'collision')

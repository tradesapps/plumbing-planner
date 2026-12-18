import unittest
from blocking import clearance

class Blocking(unittest.TestCase):
    def test_same_line(self):
        self.assertAlmostEqual(clearance(72,-5.25,72),clearance(96,-5.75,72))

    def test_far_edge(self):
        gap=clearance(96,-5.75,96)
        self.assertGreater(gap,0)
        self.assertLess(gap,.25)
        self.assertGreater(clearance(96,-5.7,96),.25)
        self.assertLess(clearance(96,-5.75,96,rise=3.5),0)

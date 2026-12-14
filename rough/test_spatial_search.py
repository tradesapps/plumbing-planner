import unittest
from spatial_search import search


class SpatialBridgeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.result=search()

    def test_generic_topologies_reach_spatial_classes(self):
        self.assertEqual(self.result["topology_status"],"complete")
        self.assertIn("('shared', 'lavatory', 'main')",self.result["supported_groups"])
        self.assertIn("('shared', 'main', 'washer')",self.result["supported_groups"])
        self.assertIn("('separate', 'main', 'main')",self.result["supported_groups"])
        self.assertEqual(set(self.result["spatial"]),{"shared","separate"})

    def test_rejected_topologies_are_explained(self):
        counts=self.result["spatial_counts"]
        self.assertGreater(counts["modeled toilet vent tie must use the allowed lavatory wet vent"],0)
        self.assertGreater(counts["wall geometry supports only separate drops or a two-port shared drop"],0)

    def test_geometry_replay_keeps_strict_conflicts_visible(self):
        for family,report in self.result["spatial"].items():
            self.assertIn("connected",report["counts"][family])
            rows=report["independent_replays"]
            self.assertTrue(rows)
            self.assertTrue(all(r["status"]=="connected" for r in rows.values()))
            self.assertTrue(all(report["results"][family][name]["metrics"]["conflicts"]
                                for name in rows))

    def test_sub_quarter_clearances_are_reported_as_warnings(self):
        for family,report in self.result["spatial"].items():
            for row in report["results"][family].values():
                metrics=row["metrics"]
                warnings=metrics["warnings"]
                self.assertEqual(metrics["gap"] < .25,
                                 "pipe clearance below 0.25 in" in warnings)
                self.assertEqual(metrics["top"] < .25,
                                 "pipe-to-floor clearance below 0.25 in" in warnings)
                # Amber clearances do not become an extra hard conflict.
                self.assertEqual(metrics["conflicts"],
                                 report["independent_replays"][row["relation"]]["conflicts"])

    def test_shared_geometry_does_not_fake_the_pinned_wet_vent(self):
        shared=self.result["spatial"]["shared"]
        self.assertFalse(shared["topology_matches"]["dry above"]["matches"])
        self.assertIn("separate dry return",shared["topology_matches"]["dry above"]["reason"])
        separate=self.result["spatial"]["separate"]
        self.assertTrue(separate["topology_matches"]["uncrossed"]["matches"])


if __name__=="__main__":
    unittest.main()

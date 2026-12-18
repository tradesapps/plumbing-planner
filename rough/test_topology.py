import unittest
from topology import enumerate_topologies, drain_trees
from topology_check import check_topology


def job(n=2):
    names=("washer","lav","wc","shower")[:n]
    return {"fixtures":[{"id":name,"type":name,"outlet":{"x":i*16,"y":24,"z":0},
                         "size":2,"wetVentHosts":["lav"] if name=="wc" else []}
                       for i,name in enumerate(names)],
            "framing":{"studSpacing":16,"joistSpacing":16,"existingHoles":[]},
            "main":{"size":3,"outlet":{"x":54,"y":96,"z":-5.7}},
            "stack":{"x":52,"z":96}}


class TopologyTests(unittest.TestCase):
    def test_two_fixture_tree_count(self):
        result=enumerate_topologies(job(2))
        self.assertTrue(result["complete"])
        self.assertEqual(len(result["topologies"]),9)

    def test_three_fixture_expands_without_code_change(self):
        result=enumerate_topologies(job(3))
        self.assertTrue(result["complete"])
        self.assertEqual(len(result["topologies"]),320)
        self.assertTrue(all(check_topology(job(3),t)["valid"] for t in result["topologies"]))

    def test_four_fixture_input(self):
        result=enumerate_topologies(job(4),limit=20000)
        self.assertTrue(result["complete"])
        self.assertEqual(len(result["topologies"]),18750)

    def test_budget_is_never_reported_as_infeasible(self):
        result=enumerate_topologies(job(3),limit=7)
        self.assertEqual(result["status"],"budget exhausted")
        self.assertFalse(result["complete"])
        self.assertEqual(len(result["topologies"]),7)

    def test_pins_and_cycles(self):
        result=enumerate_topologies(job(2),pins={"drain":{"washer":"lav","lav":"main"}})
        self.assertEqual(len(result["topologies"]),3)
        cyclic=next((t for t in drain_trees(("washer","lav")) if t=={"washer":"lav","lav":"washer"}),None)
        self.assertIsNone(cyclic)

    def test_wet_vent_requires_permission_in_fixture_data(self):
        j=job(3)
        t=enumerate_topologies(j)["topologies"][0]
        wet=dict(t,vent=dict(t["vent"],wc=("wet","lav")))
        self.assertTrue(check_topology(j,wet)["valid"])
        j["fixtures"][2]["wetVentHosts"]=[]
        self.assertFalse(check_topology(j,wet)["valid"])

    def test_checker_rejects_disconnected_and_missing_paths(self):
        j=job(2)
        t=enumerate_topologies(j)["topologies"][0]
        bad=dict(t,drain={"washer":"lav","lav":"washer"})
        self.assertFalse(check_topology(j,bad)["valid"])
        self.assertFalse(check_topology(j,{"drain":t["drain"],"vent":{}})["valid"])


if __name__=="__main__":
    unittest.main()

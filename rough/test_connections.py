import json
from unittest import TestCase
from copy import deepcopy
from compare_connections import ELIGIBLE, compare, recheck, suggested
from connections import explore, strategies
from variants import cases, vary
from roll_check import audit


class Connectivity(TestCase):
    def test_screen_depends_on_geometry_and_eligibility(self):
        for case in cases():
            job=case['job']
            orders,screen=strategies(job,ELIGIBLE)
            self.assertEqual(orders,[(1,0)])
            self.assertTrue({'shared wet','shared dry','below floor'}<=screen.keys())
        orders,screen=strategies(dict(job,bay=(0,80),outlet=(54,96,-8)),{0,1})
        self.assertEqual(len(orders),2)
        self.assertEqual(screen,{})
        self.assertNotEqual(explore(vary('','')['job'],set())['status'],'fit')

    def test_disallow_two_shifts(self):
        for dx in (-1,-2):
            job=vary('','',studs=dx)['job']
            self.assertNotEqual(explore(job,ELIGIBLE,limits=(1,1))['status'],'fit')
            solution=explore(job,ELIGIBLE)
            self.assertTrue(recheck(job,solution))
            self.assertEqual([len(p) for n,d,p in solution['runs'] if n=='branch'],[7,5])

    def test_vent_link_required(self):
        job=vary('','',shower=-16)['job']
        plan=explore(job,ELIGIBLE,paired_first=True)
        self.assertTrue(recheck(job,plan))
        self.assertNotEqual(plan['vent'],'common')
        broken=[r for r in plan['runs'] if r[0]!='vent link']
        self.assertNotEqual(audit(job,broken,'street')[0],'pass')

    def test_unmodified_ports(self):
        for delta,dx in [(1,.75),(2,-1.75)]:
            job=vary('','',studs=delta)['job']
            original=deepcopy(job)
            self.assertEqual(explore(job,ELIGIBLE)['status'],'lavatory port hits stud')
            self.assertEqual(suggested(job)['dx'],dx)
            self.assertEqual(job,original)

    def test_replay(self):
        rows=json.loads(json.dumps(compare()))
        self.assertEqual(len(rows),48)
        self.assertEqual(sum(r['before']=='fit' for r in rows),31)
        new={r['name'] for r in rows if r['before']!='fit' and r['after']=='fit'}
        self.assertEqual(new,{'Studs -1','Studs -2','shower -16'})
        for r in rows:
            if r['before']=='fit':
                self.assertEqual(r['after'],'fit')
            if r['after']=='fit':
                self.assertTrue(recheck(r['job'],r['plan']))
                self.assertTrue(recheck(r['job'],r['alternate']))
            if r.get('suggestion'):
                self.assertNotEqual(r['after'],'fit')
                self.assertTrue(recheck(r['suggestion']['job'],r['suggestion']['plan']))

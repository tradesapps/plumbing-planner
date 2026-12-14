from unittest import TestCase
from variants import vary, run, preflight, cases
from roll_check import audit
from rolled import assemble, JOB


class VariantChecks(TestCase):
    def test_baseline_and_header_choice(self):
        base=run(vary('base','joist'))
        self.assertEqual(base['status'],'fit')
        case=vary('right','joist',grid=1)
        moved=run(case)
        self.assertEqual(moved['status'],'fit')
        pipes=moved['plan']['runs']
        self.assertEqual(audit(case['job'],pipes,'street')[0],'pass')
        branches=[p for n,_,p in pipes if n=='branch']
        old=assemble(case['job'],branches)
        self.assertEqual(audit(case['job'],old,'street')[0],'collision')
        self.assertEqual(JOB['bay'],(43,59))

    def test_preflight(self):
        for dx in (-16,16):
            self.assertEqual(preflight(vary('wc','crossing',wc_x=dx)['job']),
                             'crossing exceeds bore limit')
        self.assertEqual(preflight(vary('near stud','lav',lav=-2)['job']),
                         'lavatory port hits stud')
        self.assertEqual(preflight(vary('shift frame','stud',studs=1)['job']),
                         'lavatory port hits stud')

    def test_toilet_move(self):
        row=run(vary('wc','wc_x',wc_x=2))
        self.assertEqual(row['turn'],22.5)
        runs=row['plan']['runs']
        job=dict(row['job'],floor_turn=22.5)
        self.assertEqual(audit(job,runs,'street')[0],'pass')
        self.assertEqual(audit(dict(job,floor_turn=45),runs,'street')[0],'floor angle')
        self.assertEqual(run(vary('wc','wc_x',wc_x=1))['status'],'no layout in search')

    def test_moves_change_geometry(self):
        for spec in cases():
            if spec['group']=='stack':
                runs=run(spec)['plan']['runs']
                self.assertEqual(runs[-1][2][-1],(spec['job']['stack'],0,96))

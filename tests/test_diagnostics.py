import unittest
from nexus.diagnostics import Diagnostics, RULES


class RuleTests(unittest.TestCase):
    def test_sustain_rearm_missing_gap(self):
        d=Diagnostics(5,RULES[:1])
        reports=[]
        for t in range(0,31,5):
            reports.extend(d.evaluate(dict(time=t,cpu=95)))
        self.assertEqual(len(reports),1)
        self.assertEqual(reports[0]["evidence"]["samples"],5)
        self.assertFalse(d.evaluate(dict(time=40,cpu=None)))
        self.assertFalse(d.evaluate(dict(time=90,cpu=100)))

    def test_individual_rules(self):
        f=dict(journal_window_count=4,cpu=99,pressure={"memory":{"some":7}},disk={"free":1,"total":100},
               processes=[{"cpu":150,"id":"test"}],failed_units=["fixture.service"])
        for rule in RULES:
            with self.subTest(rule=rule.name):
                d=Diagnostics(1,[rule]);reports=[]
                for t in range(25):
                    reports.extend(d.evaluate(dict(f,time=t)))
                self.assertEqual(len(reports),1)
                self.assertIn("unverified",reports[0]["confidence"])

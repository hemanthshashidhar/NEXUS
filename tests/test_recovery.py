import tempfile
import unittest
from nexus.history import History
from nexus.lab import run_lab, SCENARIOS


class RecoveryTests(unittest.TestCase):
    def test_approved_verified_audited(self):
        with tempfile.TemporaryDirectory() as tmp:
            store=History(tmp)
            for scenario in SCENARIOS:
                r=run_lab(scenario,store,lambda proposal:proposal["identifier"])
                self.assertTrue(r["diagnosis_correct"] and r["recovery_success"])
                self.assertTrue(r["cleanup_verified"])
                self.assertEqual(r["unexpected_fixture_changes"],[])
                stages=[x["stage"] for x in reversed(store.query("/audit")) if x["run"]==r["run"]]
                self.assertEqual(stages,["baseline","detected","proposed","approved","execution_started","verified"])

    def test_refusal_and_dry_run(self):
        with tempfile.TemporaryDirectory() as tmp:
            store=History(tmp)
            for dry in (True,False):
                r=run_lab("broken-config",store,lambda _: "wrong",dry_run=dry)
                self.assertFalse(r["recovery_success"])
            self.assertNotIn("execution_started",[a["stage"] for a in store.query("/audit")])

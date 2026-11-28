import tempfile
import subprocess
import unittest
from unittest.mock import patch
from pathlib import Path
from nexus.collector import Collector, process_stat


class CoreTests(unittest.TestCase):
    def test_lifetime(self):
        c = Collector()
        c.sample()
        with subprocess.Popen(["sleep", ".3"]) as child:
            f = c.sample()
            p = next(p for p in f["processes"] if p["pid"] == child.pid)
            self.assertIn(p["id"], [e["subject"] for e in f["events"] if e["kind"] == "appeared"])
            child.wait()
        self.assertIn(p["id"], [e["subject"] for e in c.sample()["events"] if e["kind"] == "disappeared"])

    def test_name_with_parentheses(self):
        original = Path("/proc/self/stat").read_text()
        self.assertEqual(process_stat(original.replace("(python3", "(p) (x", 1))["pid"], process_stat(original)["pid"])

    def test_missing_collectors(self):
        c = Collector()
        with patch.object(Path, "read_text", side_effect=PermissionError):
            f = c.sample()
        self.assertIsNone(f["cpu"])
        self.assertIn("memory", f["errors"])
        self.assertTrue(f["processes"])


    def test_absent_proc_tree(self):
        with tempfile.TemporaryDirectory() as d:
            c=Collector(Path(d))
            frame=c.sample()
            self.assertTrue(frame["boot"].startswith("session-"))
            self.assertIn("boot_id",frame["errors"])
            self.assertIsNone(frame["memory"])
            self.assertEqual(frame["processes"],[])

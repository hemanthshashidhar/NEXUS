import tempfile
import time
import unittest
from nexus.history import History


class StorageTests(unittest.TestCase):
    def test_restart_expiry_delete(self):
        with tempfile.TemporaryDirectory() as d:
            s=History(d,days=1,mib=4)
            s.record({"time":1})
            frame={"time":time.time(),"events":[{"kind":"appeared"}]}
            s.record(frame)
            s=History(d)
            rows=s.query("/history")
            self.assertEqual(len(rows),1)
            self.assertEqual(s.query("/frame",str(rows[0]["id"])),frame)
            with self.assertRaises(ValueError):
                s.query("/frame","1 UNION")
            s.clear()
            self.assertEqual(s.query("/history"),[])

    def test_size_bound(self):
        import os
        with tempfile.TemporaryDirectory() as d:
            s=History(d,mib=4)
            payload=os.urandom(40000).hex()
            for i in range(100):
                s.record(dict(time=time.time(),payload=payload))
            self.assertLess(s.path.stat().st_size,4*1048576)
            self.assertLess(len(s.query("/history")),100)

    def test_private_file_and_corruption(self):
        import os
        import sqlite3
        from pathlib import Path
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"history.sqlite3"
            path.symlink_to(Path(d)/"other")
            with self.assertRaises(OSError):
                History(d)
            path.unlink()
            path.write_bytes(b"not a sqlite database")
            path.chmod(0o600)
            with self.assertRaises(sqlite3.DatabaseError):
                History(d)
            self.assertEqual(path.read_bytes(),b"not a sqlite database")

    def test_policy_survives_cli_reader(self):
        with tempfile.TemporaryDirectory() as d:
            History(d,days=7,mib=8)
            reopened=History(d)
            self.assertEqual(reopened.days,7)
            self.assertEqual(reopened.limit,8*1048576)

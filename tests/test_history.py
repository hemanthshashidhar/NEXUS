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

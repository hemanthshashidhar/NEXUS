import subprocess
import unittest
from unittest.mock import patch
from nexus.journal import Journal, normalize


class JournalTests(unittest.TestCase):
    def test_metadata_and_deduplication(self):
        j=Journal()
        record=b'{"__CURSOR":"ref","__REALTIME_TIMESTAMP":"10000000","PRIORITY":"3","MESSAGE":"discard","_SYSTEMD_UNIT":"test.service"}'
        with patch("nexus.journal.subprocess.run",return_value=subprocess.CompletedProcess([],0,record)) as run:
            events=j.poll(20)
            self.assertEqual(events[0]["subject"],"test.service")
            self.assertNotIn("discard",str(events))
            self.assertEqual(j.poll(21),[])
            self.assertEqual(j.poll(40),[])
            self.assertEqual(run.call_count,2)
        with self.assertRaises(ValueError):
            normalize({})

    def test_unavailable(self):
        j=Journal()
        with patch("nexus.journal.subprocess.run",side_effect=FileNotFoundError):
            self.assertEqual(j.poll(10),[])
        self.assertEqual(j.error,"FileNotFoundError")

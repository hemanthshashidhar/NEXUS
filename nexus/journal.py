"""Opt-in error metadata. journalctl filters fields before emitting JSON."""
import json
import subprocess
from collections import deque


def normalize(row):
    priority=str(row.get("PRIORITY",""))
    cursor=row.get("__CURSOR")
    if priority not in ("0","1","2","3") or not isinstance(cursor,str):
        raise ValueError("invalid journal metadata")
    unit=row.get("_SYSTEMD_USER_UNIT") or row.get("_SYSTEMD_UNIT")
    return cursor,dict(kind="journal error",subject=unit[:180] if isinstance(unit,str) else "unattributed",
                       name="journal priority "+priority,recorded_time=int(row["__REALTIME_TIMESTAMP"])/1e6)


class Journal:
    def __init__(self):
        self.last=None
        self.seen=deque(maxlen=128)
        self.error=None

    def poll(self,now):
        if self.last is not None and 0<=now-self.last<15:
            return []
        since=max(now-60,self.last or now-15)
        self.last=now
        try:
            result=subprocess.run(["journalctl","--quiet","--no-pager","-b","-p","err","-n","32",
                "--since",f"@{int(since)}","-o","json",
                "--output-fields=PRIORITY,_SYSTEMD_UNIT,_SYSTEMD_USER_UNIT"],
                stdin=subprocess.DEVNULL,capture_output=True,timeout=1,check=True)
            events=[]
            for line in result.stdout.splitlines():
                cursor,event=normalize(json.loads(line))
                if cursor not in self.seen:
                    self.seen.append(cursor)
                    events.append(event)
            self.error=None
            return events
        except (OSError,subprocess.SubprocessError,TypeError,ValueError,KeyError,AttributeError) as exc:
            self.error=type(exc).__name__
            return []

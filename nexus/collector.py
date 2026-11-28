"""Unprivileged sampling. No process command lines, environments or log text."""
import os
import subprocess
import shutil
import time
import uuid
from pathlib import Path
from typing import TypedDict, NotRequired
from .journal import Journal


class Event(TypedDict):
    kind: str
    recorded_time: NotRequired[float]
    subject: str
    name: str


def process_stat(line):
    left, rest = line.split("(", 1)
    name, tail = rest.rsplit(")", 1)
    fields = tail.split()
    return dict(pid=int(left), name=name[:80], state=fields[0], parent=int(fields[1]),
                ticks=int(fields[11]) + int(fields[12]), threads=int(fields[17]),
                start=int(fields[19]), rss=max(0, int(fields[21])) * os.sysconf("SC_PAGE_SIZE"))


class Collector:
    def __init__(self, proc=Path("/proc"), journal=False):
        self.journal = Journal() if journal else None
        self.proc = proc
        self.units = None
        self.unit_check = float("-inf")
        self.unit_error = None
        self.last_units = None
        self.last_network = None
        self.previous = {}
        self.counters = {}
        self.last = None
        self.boot_error = None
        try:
            self.boot = str(uuid.UUID((proc / "sys/kernel/random/boot_id").read_text().strip()))
        except (OSError,ValueError) as exc:
            self.boot = "session-"+uuid.uuid4().hex
            self.boot_error = type(exc).__name__
        self.hz = os.sysconf("SC_CLK_TCK")

    def sample(self):
        begin = time.monotonic()
        elapsed = begin - self.last if self.last is not None else None
        errors = {"boot_id":self.boot_error} if self.boot_error else {}
        def read(key, fn):
            try:
                return fn()
            except (OSError, ValueError, IndexError, KeyError, ZeroDivisionError) as exc:
                errors[key] = type(exc).__name__
                return None

        def delta(key, values):
            old = self.counters.get(key)
            self.counters[key] = (begin, values)
            if old and all(a >= b for a, b in zip(values, old[1])):
                return [(a-b)/(begin-old[0]) for a, b in zip(values, old[1])]
            return None

        def cpu():
            fields = list(map(int, (self.proc/"stat").read_text().splitlines()[0].split()[1:9]))
            d = delta("cpu", [sum(fields), sum(fields[3:5])])
            return round(100*(1-d[1]/d[0]), 2) if d and d[0] else None

        def memory():
            m = {row.split(":")[0]: int(row.split()[1])*1024 for row in
                 (self.proc/"meminfo").read_text().splitlines() if row.endswith("kB")}
            return {k: m[k] for k in ("MemAvailable", "MemTotal", "SwapTotal", "SwapFree")}

        def network():
            result = []
            for line in (self.proc/"net/dev").read_text().splitlines()[2:]:
                name, counts = line.rsplit(":", 1)
                fields = counts.split()
                rx, tx = int(fields[0]), int(fields[8])
                name = name.strip()
                rates = delta("net/"+name, [rx, tx])
                result.append(dict(name=name, rx=rx, tx=tx, rates=rates))
            return result

        def disk_io():
            rows = []
            for line in (self.proc/"diskstats").read_text().splitlines():
                parts = line.split()
                if Path("/sys/block", parts[2]).is_dir():
                    rows.append(dict(name=parts[2], rates=delta("disk/"+parts[2],
                                [512*int(parts[5]), 512*int(parts[9])])))
            return rows

        def pressure(resource):
            return {row.split()[0]: float(row.split()[1].split("=")[1]) for row in
                    (self.proc/"pressure"/resource).read_text().splitlines()}

        if begin-self.unit_check >= 30:
            self.unit_check = begin
            try:
                result = subprocess.run(["systemctl","--user","--failed","--type=service",
                    "--no-legend","--plain","--no-pager"],capture_output=True,timeout=.7,
                    check=True)
                self.units = [line.split()[0].decode(errors="replace")[:180] for line in
                              result.stdout.splitlines()[:64] if line.strip()]
                self.unit_error = None
            except (OSError, subprocess.SubprocessError) as exc:
                self.units = None
                self.unit_error = type(exc).__name__
        if self.unit_error:
            errors["user_services"] = self.unit_error
        processes = {}
        events: list[Event] = []
        skipped = 0
        entries = read("processes", lambda: list(self.proc.iterdir()))
        for path in entries or []:
            if not path.name.isdigit():
                continue
            try:
                p = process_stat((path/"stat").read_bytes().decode(errors="replace"))
            except (OSError, ValueError, IndexError):
                skipped += 1
                continue
            key = f"{self.boot}/{p['pid']}/{p['start']}"
            old = self.previous.get(key)
            if old:
                p["executable"]=old.get("executable")
            else:
                try:
                    p["executable"]=Path(os.readlink(path/"exe")).name[:160]
                except OSError:
                    p["executable"]=None
            p.update(id=key, cpu=round(max(0, p["ticks"]-old["ticks"])*100/self.hz/elapsed, 2)
                     if elapsed and old else None)
            processes[key] = p
        if self.last and entries is not None:
            for kind, source, missing in (("appeared", processes, self.previous),
                                         ("disappeared", self.previous, processes)):
                events.extend(Event(kind=kind, subject=k, name=source[k]["name"])
                              for k in source.keys()-missing.keys())
        self.previous = processes
        self.last = begin if entries is not None else None
        sample = dict(time=time.time(), boot=self.boot, cpu=read("cpu", cpu),
                      memory=read("memory", memory), network=read("network", network),
                      failed_units=self.units, disk=read("disk", lambda: shutil.disk_usage("/")._asdict()),
                      io=read("io", disk_io), load=read("load", os.getloadavg),
                      uptime=read("uptime", lambda: float((self.proc/"uptime").read_text().split()[0])),
                      pressure={r: read(r+" pressure", lambda: pressure(r)) for r in ("cpu","io","memory")},
                      processes=list(processes.values()), events=events, errors=errors, skipped=skipped)
        for label,current,previous in (
            ("user unit failure",set(self.units) if self.units is not None else None,self.last_units),
            ("interface",{n["name"] for n in sample["network"]} if sample["network"] is not None else None,self.last_network)):
            if current is not None and previous is not None:
                for kind, names in (("appeared", current-previous),("disappeared",previous-current)):
                    events.extend(Event(kind=label+" "+kind,subject=name,name=name) for name in sorted(names))
            if label=="interface":
                self.last_network=current
            else:
                self.last_units=current
        if self.journal:
            sample["journal_window_count"]=None
            last_poll=self.journal.last
            fresh=self.journal.poll(sample["time"])
            events.extend(fresh)
            if self.journal.error:
                errors["journal"]=self.journal.error
            elif last_poll!=self.journal.last:
                sample["journal_window_count"]=len(fresh)
        sample["collection_ms"] = round((time.monotonic()-begin)*1000, 2)
        return sample

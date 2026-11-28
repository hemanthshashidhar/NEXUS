"""Thresholds describe observations. Possible causes remain hypotheses."""
from collections import deque
from dataclasses import dataclass
from typing import Callable


@dataclass(frozen=True)
class Rule:
    name: str
    measure: Callable
    threshold: float
    duration: float
    units: str
    cause: str
    check: str


def used_disk(f):
    d=f.get("disk")
    return 100*(1-d["free"]/d["total"]) if d and d["total"] else None


def busiest(f):
    return max((p["cpu"] for p in f.get("processes",[]) if p["cpu"] is not None),default=None)


RULES=(
    Rule("Sustained system CPU utilization",lambda f:f.get("cpu"),90,20,"%",
         "Runnable tasks may be competing for CPU.","Inspect processes sorted by CPU during the recorded interval."),
    Rule("Memory stalls",lambda f:(f.get("pressure",{}).get("memory") or {}).get("some"),5,15,"% PSI avg10",
         "Memory reclaim may be delaying work.","Compare available memory, swap usage and process RSS."),
    Rule("Low root filesystem space",used_disk,95,5,"% occupied or reserved",
         "Usage or reserved blocks may limit usable capacity.","Review root filesystem free space and its trend."),
    Rule("High single-process CPU demand",busiest,95,20,"% of one core",
         "A compute-intensive workload may be intentional.","Inspect the busiest process in the evidence frame."),
    Rule("Repeated journal errors",lambda f:f.get("journal_window_count"),3,0,"new records in poll window",
         "One or more applications or services may be failing repeatedly.","Review unit names and priority metadata in the recorded frame."),
    Rule("Failed user units",lambda f:len(f["failed_units"]) if f.get("failed_units") is not None else None,1,0,"units",
         "The user manager reports a failed unit.","Inspect the named user unit and its configuration locally."),
)


class Diagnostics:
    def __init__(self,interval,rules=RULES):
        self.interval=interval
        self.rules=rules
        self.active={}
        self.recent=deque(maxlen=16)
        self.previous=None

    def evaluate(self,f):
        now=f["time"]
        if self.previous is None or not 0<now-self.previous<=self.interval*2.5:
            self.active.clear()
            self.recent.clear()
        self.previous=now
        for event in f.get("events",[])[-16:]:
            self.recent.append(dict(event,time=now))
        reports=[]
        for rule in self.rules:
            value=rule.measure(f)
            if value is None or value<rule.threshold:
                self.active.pop(rule.name,None)
                continue
            subject=None
            if rule.measure is busiest:
                subject=max(f["processes"],key=lambda p:p["cpu"] or 0)["id"]
                if self.active.get(rule.name,{}).get("subject")!=subject:
                    self.active.pop(rule.name,None)
            state=self.active.setdefault(rule.name,dict(since=now,samples=0,sent=False,subject=subject))
            state["samples"]+=1
            if state["sent"] or now-state["since"]<rule.duration:
                continue
            state["sent"]=True
            evidence=dict(value=round(value,2),units=rule.units,threshold=rule.threshold,
                          since=state["since"],observed_at=now,samples=state["samples"])
            if rule.measure is busiest:
                evidence["process"]=subject
            if rule.name=="Failed user units":
                evidence["units_observed"]=f["failed_units"]
            reports.append(dict(description=rule.name,severity="warning",evidence=evidence,
                                related=[e for e in self.recent if 0<=now-e["time"]<=60],
                                possible_cause=rule.cause,confidence="High for observed threshold crossing. Cause unverified.",
                                next_check=rule.check,recovery="Review evidence locally. No host action registered."))
        return reports

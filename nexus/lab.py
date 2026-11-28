"""Recovery authority exists only inside a freshly created private directory."""
import json
import os
import select
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Action:
    identifier: str
    target: str
    before: bytes | None
    after: bytes
    effect: str


CONFIG=Action("restore-fixture-mode","mode",b"fault\n",b"ready\n","Restore the private worker's mode file.")
DEPENDENCY=Action("restore-fixture-dependency","dependency",None,b"local\n","Recreate the missing private dependency marker.")
REGISTRY={21: CONFIG,22: DEPENDENCY}
SCENARIOS={"broken-config":(21,CONFIG.identifier),"missing-dependency":(22,DEPENDENCY.identifier)}


def probe(directory):
    run=subprocess.run([sys.executable,"-I","-S",str(Path(__file__).with_name("fixture_service.py").resolve())],
        cwd=directory,env={"LC_ALL":"C"},input=b"PING\nSTOP\n",capture_output=True,timeout=2)
    if run.returncode==0 and run.stdout!=b"PONG\n":
        raise RuntimeError("worker failed readiness protocol")
    return run.returncode


def diagnose(code):
    action=REGISTRY.get(code)
    if not action:
        return None
    return dict(description="Fixture readiness failure",severity="error",
                evidence={"worker_exit":code,"probe":"PING request received no successful reply"},
                possible_cause="Invalid worker mode file." if code==21 else "Required dependency marker is absent.",confidence="Protocol-specific exit status identifies a fixture precondition.",
                next_check="Compare the fixture file with the action precondition.",related=[],
                recovery=action.identifier)


def state(directory):
    return {p.name:p.read_bytes() for p in directory.iterdir()}


def propose(directory, code):
    action=REGISTRY.get(code)
    if not action or state(directory).get(action.target)!=action.before:
        raise ValueError("fixture action precondition failed")
    return dict(identifier=action.identifier,effect=action.effect,target=action.target,
                permissions="current user, disposable fixture only",risk="low",dry_run="no write",
                approval="exact action ID",timeout_seconds=2,verification="restart worker and require PONG",
                rollback="restore injected state if readiness verification fails")


def execute(directory,code,approval,audit):
    proposal=propose(directory,code)
    if approval!=proposal["identifier"]:
        audit("declined",{})
        return False
    action=REGISTRY[code]
    audit("approved",{"action":action.identifier})
    target=directory/action.target
    audit("execution_started",{"target":action.target})
    target.write_bytes(action.after)
    try:
        verified=probe(directory)==0
    except (OSError, subprocess.SubprocessError,RuntimeError):
        verified=False
    if not verified:
        if action.before is None:
            target.unlink()
        else:
            target.write_bytes(action.before)
        audit("rolled_back",{"verified":state(directory).get(action.target)==action.before})
    audit("verified",{"ready":verified})
    return verified


def run_lab(scenario,store,approve,*,dry_run=False):
    if scenario not in SCENARIOS:
        raise ValueError("unsupported scenario")
    expected,expected_action=SCENARIOS[scenario]
    run_id=os.urandom(8).hex()
    def audit(stage,details):
        store.report("audit",dict(run=run_id,stage=stage,**details))
    with tempfile.TemporaryDirectory(prefix="nexus-lab-") as tmp:
        directory=Path(tmp)
        (directory/"mode").write_bytes(b"ready\n")
        (directory/"dependency").write_bytes(b"local\n")
        healthy=probe(directory)
        if healthy!=0:
            raise RuntimeError("healthy baseline failed")
        before=state(directory)
        audit("baseline",{"scenario":scenario,"worker_exit":healthy})
        start=time.monotonic()
        if scenario=="broken-config":
            (directory/"mode").write_bytes(b"fault\n")
        else:
            (directory/"dependency").unlink()
        code=probe(directory)
        detected_at=time.monotonic()
        incident=diagnose(code)
        detected=incident is not None
        correct=detected and code==expected and incident["recovery"]==expected_action
        verified=None
        elapsed=None
        incident_id=None
        proposal=None
        if detected:
            incident_id=store.report("incident",dict(incident,run=run_id,scenario=scenario))
            audit("detected",{"incident":incident_id,"worker_exit":code})
            proposal=propose(directory,code)
            audit("proposed",proposal)
            if not dry_run:
                answer=approve(proposal)
                started=time.monotonic()
                verified=execute(directory,code,answer,audit)
                elapsed=time.monotonic()-started
            else:
                audit("dry_run",proposal)
        after=state(directory)
        allowed=REGISTRY[expected].target
        unexpected=[k for k in before.keys()|after.keys() if k!=allowed and before.get(k)!=after.get(k)]
    report=dict(scenario=scenario,run=run_id,incident=incident_id,detection_success=detected,
                diagnosis_correct=correct,false_positives=int(diagnose(healthy) is not None),
                healthy_probes=1,detection_ms=round((detected_at-start)*1000,3),
                recovery_success=verified,recovery_ms=None if elapsed is None else round(elapsed*1000,3),
                unexpected_fixture_changes=unexpected,cleanup_verified=not directory.exists(),dry_run=dry_run)
    if dry_run:
        report["proposal"]=proposal
    store.report("benchmark",report)
    return report


def prompt(proposal):
    print(json.dumps(proposal,indent=2))
    print(f"Type {proposal['identifier']} to approve (60 seconds): ",end="",flush=True)
    if select.select([sys.stdin],[],[],60)[0]:
        return sys.stdin.readline(128).strip()
    return ""

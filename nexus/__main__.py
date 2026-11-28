import argparse
import json
import time
from .collector import Collector
from .server import serve
from .history import History
from .lab import SCENARIOS, run_lab, prompt
import sqlite3
import sys


def main():
    parser = argparse.ArgumentParser(prog="nexus")
    commands = parser.add_subparsers(dest="cmd", required=True)
    lab=commands.add_parser("lab",help="run bounded private worker experiments").add_subparsers(dest="operation",required=True)
    lab.add_parser("list")
    lab.add_parser("reports")
    lab.add_parser("audit")
    experiment=lab.add_parser("run")
    experiment.add_argument("scenario",choices=SCENARIOS)
    experiment.add_argument("--dry-run",action="store_true",help="diagnose and propose without repairing")
    server = commands.add_parser("serve", help="open a local read-only telemetry console")
    server.add_argument("--port", type=int, default=0)
    server.add_argument("--interval", type=float, default=2)
    server.add_argument("--retention-days", type=float, default=3)
    server.add_argument("--storage-mib", type=int, default=64)
    server.add_argument("--journal-metadata",action="store_true",help="include bounded journal error metadata visible to this user")
    server.add_argument("--no-history", action="store_true")
    commands.add_parser("incidents",help="list recorded diagnostic reports")
    commands.add_parser("explain").add_argument("incident",type=int)
    commands.add_parser("timeline", help="list up to 600 recorded sample times").add_argument("--before",type=int,help="list samples older than this frame ID")
    commands.add_parser("export", help="export a single recorded frame as JSON").add_argument("frame",type=int)
    commands.add_parser("clear-history", help="delete recorded frames and reports").add_argument("--confirm",action="store_true",required=True)
    for name in ("status","processes","doctor"):
        commands.add_parser(name)
    commands.add_parser("inspect").add_argument("pid", type=int)
    args = parser.parse_args()
    if args.cmd=="lab":
        if args.operation=="list":
            print("\n".join(SCENARIOS))
            return
        store=History()
        if args.operation in ("reports","audit"):
            print(json.dumps(store.query("/benchmarks" if args.operation=="reports" else "/audit"),indent=2))
            return
        result=run_lab(args.scenario,store,prompt,dry_run=args.dry_run)
        print(json.dumps(result,indent=2))
        if not result["diagnosis_correct"] or (not args.dry_run and not result["recovery_success"]):
            parser.exit(1)
        return
    if args.cmd == "serve":
        if not 0 <= args.port <= 65535 or not .5 <= args.interval <= 300:
            parser.error("port must be 0–65535 and interval 0.5–300 seconds")
        if not 0 < args.retention_days <= 365 or not 4 <= args.storage_mib <= 1024:
            parser.error("retention must be within (0,365] days and storage 4–1024 MiB")
        store = None if args.no_history else History(days=args.retention_days,mib=args.storage_mib)
        return serve(args.port, args.interval, store,args.journal_metadata)
    if args.cmd in ("incidents","explain"):
        store=History()
        rows=store.query("/incidents")
        if args.cmd=="explain":
            rows=store.get_report(args.incident,"incident")
            if rows is None:
                parser.exit(1,"incident unavailable\n")
        print(json.dumps(rows,indent=2))
        return
    if args.cmd in ("timeline","export","clear-history"):
        store = History()
        if args.cmd == "clear-history":
            return store.clear()
        data = store.query("/history",str(args.before) if args.before is not None else "") if args.cmd=="timeline" else store.query("/frame",str(args.frame))
        if data is None:
            parser.exit(1,"frame unavailable\n")
        print(json.dumps(data,indent=2))
        return
    collector = Collector()
    collector.sample()
    time.sleep(.25)
    frame = collector.sample()
    processes = frame.pop("processes")
    if args.cmd == "inspect":
        data = next((p for p in processes if p["pid"] == args.pid), None)
        if not data:
            parser.exit(1, "PID unavailable\n")
    elif args.cmd == "processes":
        data = sorted(processes, key=lambda p: p["cpu"] or 0, reverse=True)
    elif args.cmd == "doctor":
        data = {k:frame[k] for k in ("errors","skipped","collection_ms")}
    else:
        data = dict(frame, process_count=len(processes))
    print(json.dumps(data, indent=2))
    if args.cmd == "doctor" and frame["errors"]:
        raise SystemExit(1)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, sqlite3.Error) as exc:
        sys.exit(f"nexus: {exc}")

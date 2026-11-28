import argparse
import json
import time
from .collector import Collector
from .server import serve


def main():
    parser = argparse.ArgumentParser(prog="nexus")
    commands = parser.add_subparsers(dest="cmd", required=True)
    server = commands.add_parser("serve", help="open a local read-only telemetry console")
    server.add_argument("--port", type=int, default=0)
    server.add_argument("--interval", type=float, default=2)
    for name in ("status","processes","doctor"):
        commands.add_parser(name)
    commands.add_parser("inspect").add_argument("pid", type=int)
    args = parser.parse_args()
    if args.cmd == "serve":
        if not 0 <= args.port <= 65535 or not .5 <= args.interval <= 300:
            parser.error("port must be 0–65535 and interval 0.5–300 seconds")
        return serve(args.port, args.interval)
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
    main()

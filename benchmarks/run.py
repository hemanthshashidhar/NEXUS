"""Run reproducible fixture experiments in a fresh temporary history store."""
import argparse
import json
import platform
import statistics
import tempfile
from nexus.history import History
from nexus.lab import SCENARIOS, run_lab


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--approve-fixture-actions",action="store_true",required=True,
                        help="authorize only the registered repairs in these disposable experiments")
    parser.add_argument("--trials",type=int,choices=range(1,11),default=3)
    args=parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        store=History(tmp)
        results=[]
        for scenario,(_,permitted) in SCENARIOS.items():
            for _ in range(args.trials):
                def approve(proposal):
                    return permitted if proposal["identifier"]==permitted else ""
                results.append(run_lab(scenario,store,approve))
    print(json.dumps(dict(kernel=platform.release(),architecture=platform.machine(),
          median_detection_ms=statistics.median(r["detection_ms"] for r in results),
          median_recovery_ms=statistics.median(r["recovery_ms"] for r in results),trials=results),indent=2))
    return int(any(not (r["diagnosis_correct"] and r["recovery_success"] and r["cleanup_verified"])
                   or r["false_positives"] or r["unexpected_fixture_changes"] for r in results))


if __name__=="__main__":
    raise SystemExit(main())

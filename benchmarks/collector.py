"""Measure collection and storage cost at a stated interval."""
import json
import resource
import statistics
import tempfile
import time
from nexus.collector import Collector
from nexus.history import History


def main():
    sampler=Collector()
    durations=[]
    count=12
    with tempfile.TemporaryDirectory() as d:
        store=History(d)
        start=time.monotonic()
        cpu=time.process_time()
        for i in range(count):
            tick=time.monotonic()
            frame=sampler.sample()
            store.record(frame)
            durations.append((time.monotonic()-tick)*1000)
            if i<count-1:
                time.sleep(max(0,.5-(time.monotonic()-tick)))
        elapsed=time.monotonic()-start
        print(json.dumps(dict(samples=count,interval_seconds=.5,last_process_count=len(frame["processes"]),
            median_collect_and_store_ms=statistics.median(durations),max_collect_and_store_ms=max(durations),
            sampler_process_cpu_percent=100*(time.process_time()-cpu)/elapsed,
            peak_process_rss_kib=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
            sqlite_bytes=store.path.stat().st_size,unavailable=list(frame["errors"])),indent=2))


if __name__=="__main__":
    main()

# NEXUS

Explore a running Linux machine as a process constellation. Select a node to inspect its parent and children, scrub back to an earlier sample, or investigate a recorded resource incident. A separate fixture laboratory demonstrates exactly what a recovery action changed and how NEXUS verified the result.

![KERNELVERSE displaying a captured live Fedora process tree](docs/kernelverse.png)

## Run locally

Use Linux, Python 3.11 or newer with SQLite, and a modern browser. Run from this checkout. The application needs no package installation or compilation.

```sh
./nexus-cli serve
```

Open the complete loopback URL printed in the terminal, including its fragment. This grants read access for that server session. Stop with Ctrl+C. To explore without recording history, run `./nexus-cli serve --no-history`.

**Try the live view.** Start `sleep 12` in another terminal. Search for sleep, select its PID and clear the search to see its family in context. Hover over a node to highlight its parent and children. Click to pin that family, or click empty space to clear it. Drag to pan and scroll to zoom around the pointer. Watch the selected process leave the sample. Open Rewind and move the slider back to inspect it again. Pause freezes the displayed sample while the agent continues recording.

## What works

| Experience | Implemented behavior |
| --- | --- |
| Kernelverse | Batched 2D canvas, sampled parent links, CPU-driven intensity and motion, RSS sizing, entry and exit transitions, selectable relatives, process search and filters. |
| System intelligence | CPU deltas, memory and swap, load, uptime, root filesystem capacity, block-device throughput, per-interface counters and rates, kernel pressure, failed user units and collector health. |
| Rewind | Local SQLite recording, process and interface changes, changes in observed failed-unit membership, sample-by-sample playback, earlier-page navigation and JSON frame export. |
| REGEN | Sustained CPU demand, memory stalls, root-space pressure, single-process CPU demand, failed user units and repeated observed journal errors. Reports include evidence, uncertainty, preceding observations and next checks. |
| Recovery center | Read-only audit history for fixture proposals, approvals, actions, verification and rollback on failed verification. Approval is a terminal interaction. |
| Chaos Lab | Two disposable unprivileged scenarios with genuine worker failures, healthy controls and measured recovery results. |
| Settings | Inspect active recording limits and change session graphics quality. Configure recorder limits at startup. |

## CLI

```sh
./nexus-cli doctor
./nexus-cli status
./nexus-cli processes
./nexus-cli inspect 1
./nexus-cli timeline
./nexus-cli incidents
./nexus-cli lab list
./nexus-cli lab run broken-config --dry-run
./nexus-cli lab run missing-dependency
./nexus-cli lab reports
./nexus-cli lab audit
```

Use `explain ID` for a stored incident and `export FRAME_ID` for one recorded sample. The timeline returns up to 600 frames per page. Pass `timeline --before FRAME_ID` for earlier frames. Doctor reports missing collectors with a nonzero exit status. An unavailable user manager, restricted procfs or missing PSI can still allow useful partial monitoring.

### Run a recovery demonstration

Run `./nexus-cli lab run broken-config`. The CLI creates a fresh directory, verifies a healthy worker through a PING/PONG exchange, injects an invalid mode, and observes a failed worker startup. Inspect the proposed action and type its exact ID to approve it. NEXUS checks its precondition, records approval, repairs the private file and starts a fresh worker to verify readiness. The report includes the durable incident ID. Open Incidents, Chaos lab or Recovery center in the browser to inspect the results. The visible report tab checks for new results every 2.5 seconds. The CLI and server must use the same state directory, with history enabled on the server.

| Scenario | Injected ground truth | Only permitted repair |
| --- | --- | --- |
| broken-config | Mode file contains the fixture fault sentinel. Worker exits 21. | Restore the expected mode bytes. |
| missing-dependency | Required local marker is absent. Worker exits 22. | Recreate the marker with its expected contents. |

Each worker has a two-second probe timeout, one CPU-second limit, 64 MiB address-space limit and 4 KiB file-size limit. Approval expires after 60 seconds. Temporary-directory cleanup runs after success, refusal and handled failure. A forced kill of the parent can leave a small temporary directory. The fixtures exercise a dedicated subprocess protocol and local files. They do not model systemd supervision or network transport failures.

### Storage and privacy

The default sample interval is two seconds. SQLite lives under `$XDG_STATE_HOME/nexus` or `~/.local/state/nexus`. Defaults are three days and a 64 MiB main database limit. Space pressure can shorten retention. SQLite transaction journals consume additional temporary space. Use a dedicated XDG state root to keep experiments separate.

```sh
./nexus-cli serve --interval 3 --retention-days 2 --storage-mib 32
```

Optional `--journal-metadata` requests only priority and unit fields for up to 32 recent visible error records per poll. Journal messages are excluded at the source. No privilege escalation occurs when access is limited. Process metadata includes names and executable basenames. See the threat model before sharing screenshots or exports. To erase NEXUS records, stop the recorder and explicitly run `./nexus-cli clear-history --confirm`. This clears frames, incidents, benchmarks and audit rows.

## Verify and benchmark

```sh
./scripts/check
node tests/browser.mjs
python3 -m benchmarks.collector
python3 -m benchmarks.run --approve-fixture-actions --trials 3
```

Node is needed only for development checks. The browser integration test uses Node 22 and Google Chrome with a temporary profile, a private debugging pipe and a loopback server. Add `--capture` to refresh the screenshot and drawing measurements. The benchmark authorization flag applies only to the two known repairs in freshly created private fixtures.

Six recorded trials produced six correct diagnoses and six verified repairs. Six healthy probes produced zero false positives. Median detection was **114.6 ms** and median recovery was **108.3 ms**, excluding time spent waiting for approval. The unintended-change check compares other files inside the private fixture. Its scope is limited to that directory. [Trial data](benchmarks/sample.json)

A headless session displayed 375 processes. Twelve observations of canvas draw submission took 0.7–1.7 ms. These samples measure JavaScript drawing work and exclude GPU presentation latency. A separate restricted-namespace run measured the Python sampler with only three visible processes and an unavailable user manager. See the raw results for both workloads. [Browser measurements](benchmarks/browser-sample.json) · [Sampler measurements](benchmarks/collector-sample.json)

## Observability limits

- Polling can miss short-lived processes. Appearance and disappearance mean a change in visibility between samples. Per-process CPU may exceed 100% across cores. First samples have no rate.
- Parent links use observed PIDs. Process names and executable metadata can change. Executable basenames are cached within a process lifetime. Interface statistics are machine/network-namespace observations. NEXUS has no per-process socket attribution.
- Playback shows discrete recorded samples and their timestamps. Unobserved intervals and events cannot be reconstructed. Temporal proximity in an incident is context for investigation.
- The canvas draws up to 1,200 matching processes plus the selection. The directory shows the first 100 matches and the family inspector shows up to 32 relatives. Search narrows large process sets. This release uses 2D Canvas throughout.
- User unit failures are polled at 30-second intervals. Journal coverage depends on the current user's access, the polling window and record cap. Collector errors are visible in System intelligence.
- Package transaction history, comprehensive crash attribution, cgroup attribution, ML baselines, LLM integrations, eBPF, 3D rendering, host-service repairs and resource-exhaustion scenarios remain roadmap work.

## Project

See [architecture](ARCHITECTURE.md), [security](SECURITY.md), [contribution guide](CONTRIBUTING.md), [roadmap](ROADMAP.md), [project status](STATUS.md) and [MIT license](LICENSE). NEXUS is a working name. Existing software already uses Nexus in developer tooling. Public naming needs further review. [Sonatype Nexus Repository](https://help.sonatype.com/en/sonatype-nexus-repository.html)

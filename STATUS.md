# Project status

## Handoff for November 30, 2026

Resume from the Chaos Lab refresh fix (`2861201`) and the Kernelverse interaction update (`b6c2f1f`). The user plans to bring further changes next session. The endurance study below is the next roadmap item and has not started.

To revisit the last issue, start `./nexus-cli serve`, open its URL and select Chaos Lab. In a second terminal using the same state directory, run `./nexus-cli lab run broken-config --dry-run`. The completed report should appear while the tab stays open. Refresh an older browser page once to load the updated JavaScript. Use `./nexus-cli lab reports` to inspect saved results from the terminal.

**Current milestone.** Milestone 6 complete for the local vertical-slice release candidate. The original candidate was pushed to GitHub. The Kernelverse interaction update was also pushed.

**Completed functionality.** Offline Linux sampling, authenticated loopback stream, interactive 2D Kernelverse, bounded SQLite recording and historical playback, six deterministic diagnostic rules, opt-in metadata-only journal collection, private worker recovery with explicit approval and audit, two reproducible Chaos Lab scenarios, CLI and read-only browser inspectors. Settings expose recorder configuration and session graphics quality.

**Report refresh fix.** The active Chaos Lab, Recovery Center and Incidents tab now polls its report endpoint every 2.5 seconds. Verified with a fresh, private CLI dry run while Chaos Lab stayed open in Chrome. All 15 Python tests and syntax checks passed. Changed nexus/web/app.js, tests/browser.mjs and README.md.

**Kernelverse interaction update.** Hover previews a process and highlights its observed parent and children. Clicking pins the selection, clicking empty space clears it, and wheel zoom anchors at the pointer. Changed nexus/web/app.js, tests/browser.mjs, README.md and STATUS.md. All 15 Python tests and syntax checks passed. Headless Chrome verified pointer hover, selection and wheel anchoring alongside the existing live and playback suite.

**Release candidate files.** nexus/collector.py, journal.py, diagnostics.py, history.py, lab.py, server.py, __main__.py, web assets, tests/, scripts/check, nexus-cli, Makefile, CI workflow, benchmarks/, docs/kernelverse.png, README.md, LICENSE, SECURITY.md, CONTRIBUTING.md and project memory.

**Tests and actual results.**

- ./scripts/check passed. Fifteen Python tests, Python compilation and JavaScript syntax checks. Covers process lifetime, missing procfs, denied reads, journal metadata filtering, deduplication, individual rules, duration and reset, invalid and corrupt database input, private storage, retention, approval refusal, dry-run, verification and rollback.
- node tests/browser.mjs passed on the final tree using real loopback sockets and a temporary Chrome profile. Checked token denial, forbidden mutation, client disconnect, new and terminated real process visibility, selection, search, pause, network view, historical selection and playback, settings and hidden panel layout. Inspected the actual screenshot.
- Isolated CLI smoke run passed for dry-run proposal, approved real fixture repair, incident explanation and audit retrieval.
- Six benchmark trials across two scenarios passed. Six healthy controls produced zero false positives. Six repairs passed readiness verification with zero unexpected changes to other fixture files. Median detection 114.611 ms, recovery 108.313 ms. See benchmarks/sample.json.
- Headless full-host view displayed 375 processes with 0.7–1.7 ms JavaScript canvas submission time in twelve observations. Separate sampler benchmark saw only three namespace-visible processes, 1.22% sampler process CPU at 0.5 s interval and 18,552 KiB peak RSS. Neither measurement establishes interactive desktop frame rate or long-run overhead.
- make was absent on this development host. The dependency-free scripts/check entry point passed directly. The hosted CI workflow has not run.

**Local checkpoints.** The early system-memory and system-intelligence commits captured imports before their modules were staged. Independently tested local branches checkpoint/system-memory (9602649, five tests) and checkpoint/system-intelligence (36413e0, seven tests) provide runnable snapshots for these milestones. Use these refs for historical checkout. Later milestones and the current branch include the required modules.

**Current blockers.** None for running the local candidate. Journal visibility and the user manager depend on session permissions. The sandbox lacks user-manager access and needs explicit approval for loopback tests and Git writes.

**Next exact implementation task.** Run the default two-second recorder against a dedicated state directory for a 24-hour endurance study. Measure CPU, RSS growth, storage bound and collection gaps at multiple process counts. Use those measurements to prioritize changes before public release.

**Remaining critical work.** Endurance and battery measurements, broader Fedora/namespace coverage, public naming and vulnerability-reporting contact review. Optional cgroup/package history, statistical baselines, advanced rendering and additional isolation backends are deferred. Host-service recovery is outside the implemented action registry.

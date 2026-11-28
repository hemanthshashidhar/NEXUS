# Project status
Current milestone: 1, Living Linux.
Completed: unprivileged procfs collector, bounded latest-frame stream, status/doctor/processes/inspect CLI, interactive Canvas process view, network and system inspector.
Recently changed: nexus/collector.py, server.py, __main__.py, web assets, tests/test_core.py, tests/browser.mjs, ARCHITECTURE.md.
Tests: 3 Python tests passed (real child appearance/departure, stat parsing and denied collectors). JS syntax check passed. Doctor reported no collector errors and 2.02 ms for one sandbox-visible sample.
Blockers: sandbox prohibits loopback sockets; real-browser test requires sandbox escalation.
Next: add bounded SQLite recording and interactive playback.
Remaining critical work: historical investigation, diagnostic rules, recovery fixtures, benchmarks and release verification.
Browser verification: approved headless Chrome test observed a live process appear and disappear, selected a process, paused/resumed, opened network view, checked API denial and captured docs/kernelverse.png. Single draw observed at 16.8 ms.

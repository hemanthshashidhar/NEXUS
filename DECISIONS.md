# Decisions
- Use Python standard library for Linux collection, HTTP and SQLite. This host has no Rust toolchain and the runtime should need no downloads.
- Use local JavaScript and Canvas 2D to draw measured relationships with one batched scene. No hosted fonts, CDN, package installation or build chain.
- Poll procfs. Identify processes by boot ID, PID and start ticks. Observed arrivals/departures between polls are inferences and short-lived processes can be missed.
- Keep all recovery execution local to a dedicated fixture CLI. The browser only reads telemetry.
- Use compressed frames for the first release so replay never synthesizes a missing process state. Age and SQLite page budgets both limit history.
- Keep journal collection opt-in and request priority and unit fields only. Preserve missing measurements explicitly.
- Keep execution and approval in the fixture CLI. Worker protocol exit codes supply independently comparable ground truth. Benchmark verification covers readiness and other fixture files.
- Use a dependency-free test script because make is unavailable in the inspected workspace. Select MIT for this local candidate and keep NEXUS as a working name pending public naming review.

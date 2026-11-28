# Decisions
- Use Python standard library for Linux collection, HTTP and SQLite. This host has no Rust toolchain and the runtime should need no downloads.
- Use local JavaScript and Canvas 2D to draw measured relationships with one batched scene. No hosted fonts, CDN, package installation or build chain.
- Poll procfs. Identify processes by boot ID, PID and start ticks. Observed arrivals/departures between polls are inferences and short-lived processes can be missed.
- Keep all recovery execution local to a dedicated fixture CLI. The browser only reads telemetry.

# Contributing

Read AGENTS.md and STATUS.md before resuming work. Use Python 3.11+ with SQLite on Linux. The frontend uses standard browser APIs and ships as source. Run ./scripts/check before a checkpoint and node tests/browser.mjs after UI, streaming or authorization changes.

For a collector, state the source, units, timestamp semantics, permission requirements and behavior when unavailable. Separate facts and inferences. Demonstrate a real measurement. For a diagnosis, supply healthy, missing-data and abnormal cases. For a repair, document and verify its fixed target, preconditions, approval, timeout, expected effect and rollback behavior. Host alterations require separate design review.

Use synthetic names in test records. Run experiments in disposable fixtures. Keep benchmarks reproducible, include the observation scope and retain raw results. Inspect screenshots before sharing them. Keep patches focused and update the project memory with actual test outcomes.

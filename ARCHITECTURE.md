# Architecture
Foundation checkpoint. No runtime components implemented yet. See DECISIONS.md for technology choices.

## Living Linux
A single sampler owns counter deltas and timestamps. The bounded live buffer keeps the latest complete frame. Readers lag independently and skip superseded frames. A loopback HTTP server serves fixed local assets and token-protected telemetry. Canvas renders process identity, RSS, CPU and observed parent PID. CLI sample commands are independent of the server.
## System memory
The sampler compresses JSON frames into SQLite transactions. A private user directory holds the database. Age and page budget drive eviction. API readers select immutable sample IDs. REWIND fetches a bounded time index and renders actual frames on the same canvas. Playback advances one recorded sample per step.
## Diagnostics
A stateful threshold engine consumes frames before storage. Rules reset on missing data and large gaps, require sustained observations where appropriate, and emit once per episode. Reports preserve threshold evidence and a bounded selection of preceding observed events. Optional user-manager collection caches failed unit names for 30 seconds.
## Fixture recovery
The CLI creates a private temporary directory, starts a resource-limited Python worker and uses its fixed PING/STOP protocol to check readiness. Each failure code maps to a fixed repair and required prior file state. The operator types the proposed action ID; verification launches a fresh worker. A failed verification restores the fixture precondition. Audit rows identify the experiment and policy stage.
## Chaos Lab
Two fault injections break fixture configuration or remove a required dependency marker. Both use the same real worker, protocol checker and recovery registry. The benchmark compares the diagnosis with scenario ground truth, probes a healthy control, measures monotonic elapsed times, checks other fixture files and verifies cleanup. Browser audit and experiment views read stored reports; authorization happens in the CLI.

## Runtime paths

```mermaid
flowchart LR
  K[procfs and sysfs] --> C[Collector]
  S[User manager and opt-in journal metadata] --> C
  C --> D[Typed events and diagnostic rules]
  D --> H[(Private SQLite history)]
  D --> L[Single latest-frame buffer]
  L --> A[Authenticated loopback stream]
  H --> Q[Read-only history API]
  A --> V[Kernelverse and inspectors]
  Q --> V
  F[Disposable lab worker] --> P[Probe and diagnosis]
  P --> R[Action registry and CLI approval]
  R --> W[Fixture-only repair and verification]
  W --> H
```

Each live client receives SSE through authenticated fetch. One producer samples and records synchronously. This bounds queued work at the cost of slower collection when storage stalls. The browser rasterizes a weighted radial process tree, caps scene size and device pixel ratio, reduces redraw frequency under load and skips drawing in hidden tabs. Measurements are local. Frame IDs identify stored observations and boot ID plus PID plus start ticks identify a process.

Private SQLite files store compressed full frames for simple exact playback, with separate bounded reports and saved retention settings. The collector samples root disk capacity and whole block-device counters. The journal option reads a bounded metadata window every 15 seconds. Diagnostic rules use measured values and observed elapsed time and reset after collection gaps.

The server binds only the IPv4 loopback address. There is no browser write route. A CLI experiment creates a short-lived private environment and records audit and benchmark rows in the same store for inspection.

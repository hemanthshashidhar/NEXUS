# Architecture
Foundation checkpoint. No runtime components implemented yet. See DECISIONS.md for technology choices.

## Living Linux
A single sampler owns counter deltas and timestamps. The bounded live buffer keeps the latest complete frame. Readers lag independently and skip superseded frames. A loopback HTTP server serves fixed local assets and token-protected telemetry. Canvas renders process identity, RSS, CPU and observed parent PID. CLI sample commands are independent of the server.
## System memory
The sampler compresses JSON frames into SQLite transactions. A private user directory holds the database. Age and page budget drive eviction. API readers select immutable sample IDs. REWIND fetches a bounded time index and renders actual frames on the same canvas. Playback advances one recorded sample per step.
## Diagnostics
A stateful threshold engine consumes frames before storage. Rules reset on missing data and large gaps, require sustained observations where appropriate, and emit once per episode. Reports preserve threshold evidence and a bounded selection of preceding observed events. Optional user-manager collection caches failed unit names for 30 seconds.

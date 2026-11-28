# Architecture
Foundation checkpoint. No runtime components implemented yet. See DECISIONS.md for technology choices.

## Living Linux
A single sampler owns counter deltas and timestamps. The bounded live buffer keeps the latest complete frame. Readers lag independently and skip superseded frames. A loopback HTTP server serves fixed local assets and token-protected telemetry. Canvas renders process identity, RSS, CPU and observed parent PID. CLI sample commands are independent of the server.

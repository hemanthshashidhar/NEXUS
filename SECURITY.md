# Security and privacy

NEXUS runs as the invoking user. Its monitoring path reads kernel counters and whitelisted process metadata, plus optional systemd user-manager state. The opt-in journal query selects metadata before output. Process arguments, environments, executable contents, personal files, free-text journal messages and credential stores are outside the collection interface.

## Trust boundaries

- The host kernel, Python runtime, local binaries, checkout, private state directory and user's account are trusted. Treat process names, unit names and measurements as untrusted data. Browser views insert text with DOM text APIs. SQLite values use bound parameters.
- A bearer capability grants read access to telemetry. The server generates a fresh token each launch, accepts the exact loopback Host and serves a fixed asset map. The browser removes the URL fragment and keeps the token in tab session storage. CSP restricts scripts and connections to the same origin. Keep the printed URL private.
- Requests have bounded paths, standard-library header limits, socket timeouts and twelve concurrent slots. Slow live clients skip samples. A local program could occupy all slots or compromise same-user files. This service is intended for a single trusted personal account.
- The browser has no mutation endpoints. The CLI fixture registry uses fixed targets, exact approval, preconditions, isolated worker processes and post-repair verification. No host service name, shell text, container image or executable is accepted as a repair parameter. Privileged operation is outside this release.
- SQLite data is readable by its owner and is unencrypted. Retention also applies to audit history. Logs are local and mutable by the same user. Deletion cannot erase filesystem snapshots, backups or previously exported copies. CLI output, process names, stored metadata and screenshots can reveal activity.
- The private directory and worker resource limits bound these trusted fixture scenarios. A temporary directory is insufficient isolation for untrusted code. Involuntary termination can interrupt an experiment before verification or cleanup.

## Reporting

Provide a minimal description, affected revision and redacted evidence directly to the maintainer. Omit telemetry dumps, access links and personal process metadata from public reports. A public reporting address has not been designated for this local release candidate.

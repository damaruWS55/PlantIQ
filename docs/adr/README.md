# Architecture decision records

Recorded 2026-12-27. Approved principles came from the owner. Proposed mechanisms are subject to phase verification. Supersede a record explicitly when evidence changes the decision.

| Decision | Status | Revisit trigger |
| --- | --- | --- |
| [001 · Modular monolith and execution ownership](001-execution.md) | Approved direction | Measured contention or independent lifecycle need |
| [002 · Data ownership and spatial delivery](002-data.md) | Approved layers, proposed physical mapping | Warehouse concurrency, refresh or storage limits |
| [003 · Provider policy and human authority](003-inference.md) | Approved profiles, verified rule constraint | Rule change, model availability or evidence policy change |
| [004 · Local identity and runtime](004-pilot-identity.md) | Implemented for Phase 1 | Real user onboarding or enterprise identity provider |

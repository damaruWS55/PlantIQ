# ADR 001 · Modular monolith and execution ownership

2026-12-27 · Approved direction

**Context.** Fifteen modules must coordinate transactions, scheduled ingestion and conversational analysis. Independent services for each module would add distributed authorization and recovery work before the pilot.

**Decision.** One backend codebase and migration history. HTTP and worker processes share use cases. Prefect owns data schedules and backfills. LangGraph owns bounded reasoning. Domain modules enforce policy and transactions. The proposed database job ledger records leases and idempotency.

**Consequences.** Scale processes independently but release compatible versions together. Keep CPU-heavy work away from HTTP handlers. Test replay, module imports and write ownership. Consider a separate service only after profiling, an updated ADR and explicit approval.

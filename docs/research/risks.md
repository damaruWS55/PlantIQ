# Project risk register

Initial review on 27 December 2026. Likelihood and impact are qualitative engineering judgments. Owners denote functions to assign. All entries remain open until evidence demonstrates control. Review at every phase gate and immediately when a trigger occurs.

| ID | Risk and trigger | Likelihood / impact | Mitigation and contingency | Responsible role / checkpoint |
| --- | --- | --- | --- | --- |
| R01 | Unsupported runtimes, no local PostGIS path or out-of-memory builds | High / High | Isolate supported runtimes, move caches off C, measure headroom, use serial tests or approved Linux runner. Stop heavy local jobs if paging grows. | Platform / P1 |
| R02 | Scope exceeds contest window. No working decision flow by mid-February | High / High | Exercise a small cross-module case first. Escalate a narrower submission or no entry to the owner. Preserve MVP criteria. | Product / P1, P3, 15 Feb |
| R03 | Public code conflicts with proprietary datasets, assets or contributor rights | Medium / Critical | Record licenses, use permissioned or synthetic fixtures and scan release contents. Withhold publication until authorized. | Owner / P2 and P11 |
| R04 | BMKG, BPS or other terms prevent intended reuse or API access | High / High | Track written permissions and service quotas. Disable blocked adapters. Use authorized alternatives with source labels. | Data steward / P2 |
| R05 | Missing field labels, biased samples or synthetic contamination | High / High | Require real holdouts and publish inclusion counts. Keep predictions experimental or use transparent baseline scenarios. | Research / P4 |
| R06 | Temporal leakage, spatial dependence or province shift inflates accuracy | High / High | Group by estate and time, enforce availability cutoffs, inspect residuals and test transfer. Reject claims that fail independent replay. | Research / P4 and P10 |
| R07 | Clouds, incorrect CRS, sensor offsets or invalid boundaries distort features | High / High | Verify masks, reference geometries, area and alignment. Suppress low coverage and require field review. | GIS / P3 |
| R08 | Tenant leakage through jobs, caches, retrieval, database roles or reports | Medium / Critical | Restrict scopes and run adversarial two-tenant tests. Disable affected paths and initiate incident response on any disclosure. | Security / P1 onward |
| R09 | Duplicate dispatch or financial action after replay or stale approval | Medium / Critical | Bind digest, versions, expiry and actor. Atomic idempotency and reconciliation. Suspend execution if receipts disagree. | Operations / P5–9 |
| R10 | Malicious retrieval or fabricated evidence misleads an operator | Medium / Critical | Allowlisted tools, evidence validation, abstention and independent review. Drop untrusted material and disable risky tools. | AI safety / P7 |
| R11 | Provider access, spend, outage or rule changes invalidate demo | High / High | Test direct calls early, audit destinations, budget through judging and recheck rules. Disable disallowed fallback. Escalate any unresolved ambiguity. | AI and entrant / P1, P3, P7, P10 |
| R12 | Storage growth, worker contention or accidental repeated inference | Medium / High | Measure partitions, request fan-out and per-run costs. Bound retries, cut optional workloads and revisit capacity. | Platform / P2 onward |
| R13 | Solver assumptions, double-counted costs or missing emission factors misrank alternatives | Medium / High | Reconcile ledgers, label boundaries, validate feasibility independently and stress assumptions. Show uncertainty or no recommendation. | Finance and operations / P6–8 |
| R14 | Inconsistent translations, units or dates change a decision | Medium / High | Use shared catalogs, invariant IDs and multilingual golden cases. Block inconsistent exports. | QA / P1, P7, P9 |
| R15 | Single host failure or inconsistent restore loses audit history | Medium / Critical | Independent backups and timed restoration. Reconcile receipts before writes. Escalate availability design if objectives fail. | Operations / P10 |
| R16 | Multiple schedulers or warehouse writers diverge | Medium / High | Assign retry ownership, one publication pointer and idempotent keys. Roll back to the last reconciled snapshot. | Data engineering / P2 |
| R17 | Premature infrastructure or excessive libraries slow delivery | High / Medium | Require a measured bottleneck or demonstrated missing capability before adding components. Record trade-offs in ADRs. | Architecture / every gate |
| R18 | Sensitive farm data reaches an unapproved region or external tool | Medium / Critical | Review purpose, transfer rights and retention before use. Restrict egress to approved minimal fields and isolate the public demo. | Governance / P2, P7, P11 |

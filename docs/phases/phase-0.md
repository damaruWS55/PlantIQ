# Phase 0 handoff · 27 December 2026

**Result** — The design is ready for a scoped foundation phase once approved. The workstation needs preparation. Operational deployment, model effectiveness and contest compliance remain unverified.

## Findings and evidence

| Question | Decision or finding |
| --- | --- |
| What was preserved? | The [owner's requirements](../../PROJECT_CONTEXT.md) and phase boundaries. The initial workspace had no files or Git history. Local Git metadata was initialized with default settings. |
| Does the architecture fit? | Yes at design level. Use a [single backend and workers](../architecture/system.md), explicit ownership, bounded [data and AI contracts](../architecture/contracts.md) and [three ADRs](../adr/README.md). No dependency graph has been resolved. |
| What can run locally? | [Environment review](../research/environment.md) found obsolete runtimes, low memory headroom and no verified local PostGIS or container runtime. Plan supported isolated versions and lightweight tests first. |
| Which evidence exists? | [Public probes and checks](../testing/phase-0.md) support preliminary source discovery. [Rights review](../research/sources.md) leaves blocked integrations and unavailable field labels explicit. |
| Can PlantIQ enter the contest now? | No submission package exists. The [matrix](../hackathon/compliance.md) distinguishes confirmed rules, owner actions, live testing and release evidence. |
| What drives cost and risk? | Continuous compute dominates the modeled [demo subtotal](../architecture/deployment.md). [Risks](../research/risks.md) include release rights, workload size, access isolation and evidence quality. |
| How is progress assessed? | [Roadmap](../../ROADMAP.md) with gates P0–P12 following the 28 December 2026 renumbering, [scientific protocol and QA](../testing/strategy.md) and [security controls](../../SECURITY.md). |

## Outstanding decisions in dependency order

| When needed | Decision and suggested path | Effect if unresolved |
| --- | --- | --- |
| Before P1 | Owner explicitly authorizes the foundation phase | No implementation |
| P1 setup | Select a supported PostGIS development path after checking resources. Prefer an existing approved host or disposable Linux runner. Choose identity source and initial permission matrix before auth implementation. | Local unit work can proceed after phase approval. Database or identity acceptance remains blocked until tested. |
| First live Nebius call | Entrant confirms account, authorized usage, region and spending cap. Keep credentials outside the repository. | Use offline transport tests only. Live competition evidence stays open. |
| Before crop-specific P3 work | Choose a pilot commodity, decision horizon, representative blocks, target unit and steward for actual records | Limit work to generic pipelines, authorized public samples and labelled fixtures. |
| Before real data use | Confirm operator rights, sensitive-data location, retention, data processing and export permissions | Keep restricted data out of processing and external providers. |
| Before P5 and P9 | Approve practical improvements, risk tolerances, cost conventions, hard constraints and decision authority | Keep comparisons exploratory. No field promotion or automated commitments. |
| Before public release | Confirm eligibility and contributor rights, choose an OSI-approved license, approve public repository and hosting budget, check terms and authorize release actions separately | No public license applied, no deployment or submission. |

No unresolved choice prevents completing the documentation phase. During later work ask only the first critical question that blocks the approved task. Keep decisions and evidence dated.

## Approved scope boundary

No application source, migrations, containers, CI workflows, synthetic dataset, model, secret, registration, paid resource, commit, push, deployment or public release was created. At the close of Phase 0, the [Phase 1 plan](../../ROADMAP.md) was pending explicit authorization. The [Phase 1 handoff](phase-1.md) records subsequent work.

# PlantIQ

Integrated Plantation Industrial Intelligence Platform for Indonesia

**Phase 0 · 27 December 2026** — Architecture, evidence and delivery plan. There is no installable application, live deployment or evaluated model yet. Phase 1 requires explicit approval.

PlantIQ will let plantation teams in Lampung and Bengkulu investigate crop conditions, estimate production, compare supply and transport plans, and review their financial and environmental effects. A person with the right authority decides whether to proceed.

## Start here

| If you need to… | Read |
| --- | --- |
| Resume the project | [Approved scope and decisions](PROJECT_CONTEXT.md) · [Working agreement](AGENTS.md) · [Changes](CHANGELOG.md) |
| Plan delivery | [Phases and acceptance criteria](ROADMAP.md) · [Phase 0 handoff](docs/phases/phase-0.md) |
| Trace a decision across all 15 modules | [System boundaries and monorepo](docs/architecture/system.md) · [Data and agent contracts](docs/architecture/contracts.md) |
| Review trade-offs | [Architecture decisions](docs/adr/README.md) · [Runtime compatibility](docs/research/environment.md) · [Risk register](docs/research/risks.md) |
| Choose inputs and assess claims | [Data rights and coverage](docs/research/sources.md) · [Scientific evaluation and QA](docs/testing/strategy.md) · [Phase 0 checks](docs/testing/phase-0.md) |
| Prepare a pilot | [Infrastructure and cost scenarios](docs/architecture/deployment.md) · [Security](SECURITY.md) |
| Prepare a Devpost entry | [Nebius compliance and evidence](docs/hackathon/compliance.md) |

## First workflow to prove

A planner opens a block with a vegetation alert. An agronomist checks image quality and weather before a forecast is used. The planner compares dispatch options under inventory, cost and risk limits. The reviewer sees the source dates, uncertainty and trade-offs, then approves or rejects a versioned proposal. An auditor can reconstruct the report in any supported language.

Use clearly labelled synthetic operations until the operator authorizes field records. Public imagery cannot establish actual yield, revenue or avoided emissions. A public release also needs a license decision and a rights review.

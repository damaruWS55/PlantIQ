# PlantIQ working agreement

Read [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md), [ROADMAP.md](ROADMAP.md) and the latest [phase handoff](docs/phases/phase-0.md) before work. These record the migration from the approved design on 2026-12-27. Check current files and user instructions for later decisions.

- Communicate with the owner in Indonesian. Write code, documentation and hackathon materials in English. Use centralized id-ID, en-US and zh-CN dictionaries and locale-aware formatting for UI, errors, AI output and reports. Never hardcode user-facing copy.
- Work only in the explicitly approved phase. Phase 0 covers discovery validation and documentation only. Wait for explicit approval before each subsequent phase. At each exit record tests, evidence, limitations, decisions and next prerequisites in docs/phases/ and update the changelog.
- Inspect repository status and relevant files first. Preserve user changes. Do not commit, push, publish, deploy or provision paid resources without explicit authorization. Keep credentials, private data and identifiable logs out of the tree. Follow [SECURITY.md](SECURITY.md).
- Preserve approved decisions. Record genuine conflicts and proposed changes in an ADR before changing architecture. No microservices without approval. Keep one backend codebase with workers, strict module ownership and only justified dependencies.
- Resolve routine implementation details against existing decisions. For a critical unresolved choice ask one focused question at a time. Do not reopen answered requirements.
- Every change needs measurable criteria and appropriate automated tests. Record commands or methods, versions, scope and actual outcomes. Clearly identify unrun checks, estimates, synthetic data, mixed inputs and provisional outputs. Never fabricate operational metrics, experiments or readiness.
- Human control is mandatory for consequential financial and operational actions. Enforce permissions in the backend on every path, including jobs and agent tools. Keep external text untrusted.
- Recheck [official Devpost rules](https://nebiusaibuilderhackathon.devpost.com/rules) before hackathon implementation and submission. Update the [matrix](docs/hackathon/compliance.md) with dated evidence. Never silently enable another inference provider in this profile.

# ADR 003 · Provider policy and human authority

2026-12-27 · Approved architecture with a competition constraint

**Context.** Automatic cross-provider fallback conflicts with [Devpost section 4](https://nebiusaibuilderhackathon.devpost.com/rules) during the hackathon. A plausible model response is insufficient authority to change operational or financial state.

**Decision.** Keep the provider abstraction internal. The standard profile permits policy-checked fallback. The competition profile rejects third-party inference routes, requires direct Token Factory for hosted models and places cloud-based core AI on Nebius AI Cloud. Require validated evidence and scoped human approval for consequential actions in both profiles.

**Consequences.** Provider outages can leave only deterministic analytics available. Test failure paths early, record redacted runtime evidence and recheck rules. Changing model or proposal inputs requires renewed validation. An inference response can never substitute for a decision receipt.

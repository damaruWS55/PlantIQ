# Nebius AI Builder Hackathon · compliance and evidence

**Reviewed 27 December 2026. Status — potentially eligible, no entry or runtime compliance established.** [Official rules](https://nebiusaibuilderhackathon.devpost.com/rules) control over the [overview](https://nebiusaibuilderhackathon.devpost.com/) under §11. Reopen both before implementation choices, at the first live test and immediately before entry. Record changes by date. Request written organizer clarification for ambiguous terms before the deadline. Do not send or register on the owner's behalf without authorization.

Phase references follow the 28 December 2026 roadmap revision. This numbering change leaves the rules review date and evidence unchanged.

On 29 December 2026 the official rules were rechecked for Phase 2. Section 4 still requires a qualifying Nebius product and evidence of real use. The Phase 2 frontend uses synthetic fixtures and does not close the runtime gate. See the [official rules](https://nebiusaibuilderhackathon.devpost.com/rules) and [Phase 2 handoff](../phases/phase-2.md).

## Clock

| Event (§1) | US Pacific local time | Asia/Jakarta (WIB) |
| --- | --- | --- |
| Opens | 18 Dec 2026 10:00 | 19 Dec 2026 01:00 |
| Submission cutoff | 11 Mar 2027 12:00 | **12 Mar 2027 03:00** |
| Judging begins | 12 Mar 2027 13:00 | 13 Mar 2027 04:00 |
| Judging ends | 9 Apr 2027 13:00 | **10 Apr 2027 03:00** |
| Expected results | Around 27 Apr 2027 noon | Around 28 Apr 2027 02:00 |

Pacific daylight saving changes during judging. Proposed internal freeze is 8 March WIB, allowing time for a clean install, video review and upload. The owner controls release and entry.

## Compliance matrix

Each open row needs dated evidence identifying the tested revision, actor or reviewer, environment and result. Keep private records out of the public repo. A planning document or mock cannot close a runtime requirement.

| Rule | Condition and PlantIQ treatment | Current evidence or missing proof | Owner / gate |
| --- | --- | --- | --- |
| §3 | Indonesia is listed. Verify legal majority, residency or entity, every team member, representative authority, sanctions and conflict exclusions | Country confirmed only. Private eligibility declarations pending | Entrant / before registration |
| §4 | Register, obtain permitted developer access, enter required fields during the window | No registration or entitlement checked. Save confirmation and final receipt privately | Entrant / P1–12 |
| §4 | Build an AI application using at least one qualifying Nebius product. Hosted inference requires direct Token Factory runtime calls. Cloud compute for core AI must run on Nebius AI Cloud | [Unauthenticated probe](../testing/phase-0.md) only. Need trace, model ID, usage and deployment inventory with compute evidence where applicable | AI and operations / P1, P8, P11 |
| §4 | Fresh work or significant updates during the window. Explain any pre-existing elements and changes | Empty local directory recorded. Prior design exists. Preserve dated baseline, implementation history and demo diff | Engineering / P1–12 |
| §§4,7 | Original work, ownership, permissions for third-party code, assets, integrations, data, trademarks and publicity. Check preferential support restrictions | [Data inventory](../research/sources.md) partial. Need ownership sign-off, contribution rights, notices and support review | Owner / before release |
| §4 | Reliable install and operation on declared platform matching claims and video | No application. Need clean-machine run, test report and script-to-feature mapping | QA / P11 |
| §4 | Public GitHub, GitLab or Bitbucket repository with all required code, assets, README setup and a detectable OSI-approved root license | Local documentation only. License and publication undecided. Verify public incognito access and repository license display | Owner / P12 |
| §4 | Working demo, hosted app or test build. Local projects may use the documented repository route. Free unrestricted judging access through judging end | Prefer isolated hosted demo with permitted fixtures. Supply private test credentials via judging instructions if required. Check access and funding through 10 Apr WIB | Operations / P12 |
| §4 | English materials or English translations. Describe features, Nebius usage and partners. Complete product feedback and identify integrations | English technical notes only. Need submission copy, test instructions and completed form | Entrant / P12 |
| §4 | Public YouTube link with working footage and spoken Nebius explanation. Target under three minutes to meet the stricter wording. Clear all media rights | Need public playback test, duration, narration and asset ledger. Avoid unlicensed marks and music | Entrant / P12 |
| §§4–5 | Distinct submissions if multiple. Freeze entry at cutoff except permitted corrections | Plan one submission. Save release digest, artifact links, receipt and approved exceptions | Entrant / P12 |
| §§6,8 | Pass theme and Nebius viability check. Assess implementation, presentation/documentation, impact and originality equally | Need trace, reproducible setup, actual user task evidence and explanation of the distinctive decision workflow | QA / P11–12 |
| §§7–10 | Review publicity, entrant rights, employer permission, verification, forms, taxes and representative obligations | Private review pending. If selected, track the ten-business-day forms window from dispatch | Entrant / before entry and after notice |

## Deployment profile and early tests

**Phase 1 check, 27 December 2026.** Rechecked §4 and the direct API base URL. [Transport tests](../../apps/backend/tests/test_provider.py) cover rejected routes, forbidden fallback, missing key, timeout, redirect and synthetic success. The profile validates at application startup. The isolated [probe](../../apps/backend/src/plantiq/provider.py) is opt-in. No authorized credentials, model selection or spending allowance were supplied. Entrant to authorize access, then engineering to capture a live trace. Hosting and compliance remain open. An MIT file exists locally. Public release evidence for this revision is pending.

- **Standard** uses an internal policy router with permitted models and providers. **Hackathon** validates provider configuration at startup, uses the [direct Token Factory API](https://docs.tokenfactory.nebius.com/quickstart) at `https://api.tokenfactory.nebius.com/v1/` and denies other hosted inference, including embeddings, rerankers and hidden SDK fallbacks. No external inference proxy. Run cloud-hosted graph, training and inference workloads on Nebius AI Cloud where applicable. External hosting of the frontend and non-inference data or tools is permitted. Both products are not universally required.
- P1 validates the endpoint allowlist, missing credentials, timeouts and forbidden fallback using transport tests. With authorized access and spend, run a minimal direct synthetic request in P1, repeat with a structured evidence packet by P4. Preserve sanitized host, request ID, date, model, usage and schema result. If access is absent, flag the live gate as blocked and carry it forward explicitly. Never treat a 401 as inference.
- P8 replay the entire graph in all three languages, test provider loss and verify zero other inference destinations. P11 verify actual compute placement, rate limits, budget and redacted execution traces against the release. If AI is unavailable, show a localized status and deterministic results only.
- The rules describe possible Builder Program credits of USD 25 for each Nebius product, review taking up to two business days and activation before cutoff. Approval is uncertain. Exclude credits from budgets and check remaining balance through judging.

## Optional awards (§8)

One overall and at most one bonus prize per project. These conditions do not apply to the general entry. No partner use has been demonstrated.

| Technology | Meaningful experiment | Qualification evidence and decision |
| --- | --- | --- |
| NVIDIA | [Nemotron 3.5 Super VL](https://nebius.com/models/nvidia/Nemotron-3.5-Super-VL) could reconcile a permitted field inspection image or scanned ticket with structured records, with uncertain extraction routed to review | This specific model must contribute materially. Generic NVIDIA GPU use is insufficient. Compare extraction accuracy and review time to a structured-only baseline. No dedicated GPU unless profiling warrants it. |
| Tavily | [Search API](https://docs.tavily.com/documentation/api-reference/endpoint/search) for fresh public agronomy evidence when the curated corpus misses a question | Needs a functional runtime API request. Record dated citations, retrieval gain and latency. Exclude private queries and hosted answer generation. Defer if curated retrieval suffices. |
| Composio | [Direct tool execution](https://docs.composio.dev/docs/sessions-vs-direct-execution) to create a follow-up task in an operator's existing system after human approval | Needs an actual runtime call. Require a real workflow need, scoped connection, consent, replay protection and receipt. No external writes during Phase 0. |

## Schedule risk

The integrated enterprise MVP has no validated delivery velocity. Rehearse the block-alert-to-dispatch decision with a clearly disclosed synthetic ledger first. Check live access by P4, evidence quality by P8, and release feasibility by 15 February 2027. If readiness slips, obtain an owner decision on a narrower truthful entry or skipping this contest. This does not waive phase approvals, security checks or the full MVP scope.

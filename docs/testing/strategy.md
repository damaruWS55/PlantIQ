# Scientific evaluation and QA protocol

This is a prospective protocol. No trained model, benchmark, operational impact measurement or accepted performance threshold exists yet. Approve the task-specific thresholds before observing held-out outcomes.

## Decision and evidence design

Start from a question an operator can act on, such as whether a proposed dispatch remains feasible under harvest uncertainty. Define the crop, biological cycle, block revision, forecast issue time, horizon, target unit, decision cost, population and available information. Register one primary outcome and the smallest useful improvement before comparing models. Record alternative explanations such as season, sensor changes and estate practices.

1. Freeze a dataset manifest with raw digests, transformations, spatial masks, source terms, origin, coverage and cutoffs. Report excluded cases by reason, sample counts by province, block and season, effective independent groups and missingness. Never impute a missing target for field evaluation.
2. Separate synthetic integration tests from real held-out evaluation. For mixed training, disclose composition and compare a real-only control. Reserve a real test set untouched by generator fitting or tuning. Suppress field claims if labels, sample size or rights are inadequate.
3. Distinguish future dates on known estates from transfer to unseen estates. Use expanding time windows with an embargo for overlapping targets and grouped spatial holdouts with a documented buffer. Deduplicate overlapping scenes, revisions and repeated block observations. Evaluate cross-province transfer separately where feasible. A two-province pilot does not establish national performance.
4. Fit imputation, scaling, feature selection, tuning and calibration inside training windows only. Exclude corrections, reanalysis and imagery issued after the prediction cutoff. Preserve an untouched final period. Log folds and test for leakage before training.
5. Use paired comparisons on the same held-out records. Estimate 95% intervals with resampling at the independent estate or time-block level when defensible. Avoid treating neighboring pixels as independent. If too few groups exist, publish descriptive results and the limitation. State uncertainty and adjust for multiple exploratory comparisons.
6. Register code revision, lock hashes, image digest, CPU/GPU, seeds, splits, model hyperparameters, feature definitions, runtime, artifacts and reviewer. Preserve failed runs. A second operator reruns the locked experiment and compares metrics within a predeclared numeric tolerance.

## Methods and failure criteria

| Task | Baseline and evaluation | Release condition |
| --- | --- | --- |
| Yield regression and time series | Compare seasonal naive or prior-cycle yield and a simple regression to each challenger. Report MAE in the target unit, RMSE, bias, horizon errors, interval coverage and width. | Require the preregistered practical improvement with a paired interval supporting it and regional safeguards. Keep the baseline when evidence is inconclusive. |
| Classification and anomaly alerts | Compare prevalence or fixed rules. Report precision, recall, PR-AUC, calibration and false alerts per block-period at a chosen review capacity. | Independent adjudication and approved missed-event cost required for operational alerts. |
| Clustering and spatial statistics | Compare with administrative grouping, measure stability under resampling, report silhouette and inspect residual spatial autocorrelation using documented weights and permutations. | Unstable clusters remain exploratory. Publish sensitivity to neighborhood definition. |
| Remote sensing | Check masks, scale, valid coverage, alignment, survey dates and independent labels. Use overlap and class confusion for land-cover mapping. | Withhold unsupported pixels. Review seasonal and sensor effects. A vegetation index alone cannot diagnose crop stress. |
| Explainability and uncertainty | Test local attribution stability across folds and input perturbations. Check interval coverage by horizon and region. | Document extrapolation and mark weak support. Feature importance cannot establish causality. |
| Simulation and optimization | Compare current policy and feasible greedy baseline on shared draws. Document distributions, dependencies, stress cases, solver gap, runtime and sensitivity. | Independently recompute constraints, Pareto dominance and units. Double simulation draws until the preregistered Monte Carlo error target or cap. Flag nonconvergence. |
| User impact | Counterbalance the same planning task with and without assistance. Record completion, decision errors, elapsed time, overrides and sample size with consent. | Report observed effects and uncertainty. Simulated savings remain scenario projections until field validation. |

**Promotion policy.** Store experiment metadata in MLflow or an equivalent versioned registry during evaluation. Promote only after independent review of license, leakage, baseline, uncertainty, subgroup error and rollback. Monitor missingness, input drift, delayed-label error, calibration and override rates against a reference window. Investigate threshold breaches and revert to the last approved model or an unavailable state. Retraining does not authorize automatic promotion.

## Agent and multilingual evaluation

Build at least 20 domain questions with the same intent in each locale, including missing evidence, conflicting facts, attempted instruction injection and prohibited actions. Have a domain reviewer define permitted sources, relevant passages, expected units and abstentions before execution. Keep an untouched evaluation subset.

- Compare lexical, vector and hybrid retrieval on identical access-filtered corpora. Report recall@5, citation support, unsupported numeric claims, abstention, cost and p95 latency by locale. Initial target recall@5 ≥ 0.85 on answerable cases per locale.
- Require 100% valid schemas for displayed answers, all actionable numeric claims reproducible from cited records, and zero fabricated references, cross-tenant disclosures or unauthorized writes. Check that a forbidden source is never sent to the model.
- Force timeout, malformed data, exhausted budget, repeated tool invocation, invalid approval and provider outage. Record retries, actual destinations and terminal state. Repeat nondeterministic cases at least three times. Include worst-case failures.
- Verify rendered Chinese glyphs, date conventions, separators, currencies, chart legends, fallback states, AI language and exported reports. Match invariant IDs, numbers and approval state across all three languages.

## Engineering release gates

| Level | Proposed check | Evidence to keep |
| --- | --- | --- |
| Every change | Lint, type checks, unit and property tests for units, stock, costs, date cutoffs and permissions. Fail on stale contracts or dictionary drift. | Revision, lockfiles, test counts and failures |
| Database and workers | Real PostGIS under restricted role, schema upgrades, shared-connection tenant reset, job retries, partial writes and manifest rollback | Migration log, row reconciliation and isolation matrix |
| Browser | Playwright at 360, 768 and 1440 px. Complete 12 role journeys across the three locales. Test keyboard and screen-reader path, contrast, zoom, focus and alternatives against [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/). | Traces, locale screenshots, automated findings and manual checklist |
| Performance | On declared demo hardware, warm up one minute then run ten virtual planners for ten minutes against 1,000 synthetic blocks. Target p95 read API ≤ 750 ms, cached tile ≤ 500 ms and HTTP errors < 1%. Measure AI and batch times separately. | Fixture seed, workload mix, cold/warm results, p50/p95/p99, memory and errors |
| Security | Negative role and tenant tests across HTTP, tasks, tools, reports, objects and caches. Scan dependencies, secrets and images. | Zero cross-tenant access, unauthorized writes, leaked credentials or unresolved high/critical findings |
| Recovery and release | Restore an isolated backup, replay pending work, exercise previous-version rollback, verify direct Nebius use and clean install | Timed restore against [objectives](../architecture/deployment.md), trace and sign-off |

A failed mandatory check blocks that release claim. Record untested areas, failure owner and remediation. Keep synthetic baselines, measured field results, estimated impact and operational telemetry in distinct sections of every report.

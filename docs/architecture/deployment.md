# Deployment, capacity and cost scenarios

Planning estimates as of 27 December 2026. No resources created or quoted. Validate regional supply, account limits, product restrictions, data location, latency from Indonesia and actual workload before any purchase.

## Environments

| Environment | Proposed shape | Limits and decision |
| --- | --- | --- |
| Local development | Existing workstation, isolated runtimes on D, one heavy process at a time. Aim for 16 GiB RAM and 30 GiB working space for a combined stack | Current free memory and system disk are tight. Run small checks serially. Prefer an existing approved Linux development database or CI runner if a local PostGIS instance is impractical. Avoid loading full scenes into RAM. |
| CI | Disposable Linux runner, pinned database with PostGIS, isolated test storage, fake inference by default | Use synthetic fixtures, temporary credentials and least-privilege workflow permissions. Live tests require approved credentials and budget in a separate protected job. |
| Hackathon demo | One candidate Nebius AI Cloud CPU VM, 4 vCPU / 16 GiB RAM, 100 GiB SSD, 100 GiB standard object storage, direct Token Factory | Serve the web app, monolith, spatial DB and one worker with CPU limits. Precompute expensive layers. Single host can fail. Reserve uninterrupted judging availability and test restoration. |
| Hybrid pilot | Two 4 vCPU / 16 GiB hosts for application and data workloads, 200 GiB SSD total, 500 GiB object capacity | Keep restricted operational data on approved infrastructure. Transfer only permitted features to cloud workers. Separate DB host does not provide high availability. Test capacity before accepting an SLA. |

Use Compose profiles for web/API/worker, data and optional monitoring. Private network for database, job coordinator, experiment tracking and object access. Terminate TLS at ingress. Restrict worker egress by source and profile. Do not expose a public database, Prefect console or unrestricted raster proxy. Run a separate isolated demo tenant with revocable access and no private data.

## Monthly USD examples

[Detailed compute rates](https://docs.nebius.com/compute/resources/pricing) list non-GPU Genoa at $0.015 per CPU-hour plus $0.0045 per GiB-hour and network SSD at $0.071 per provisioned GiB per 730 hours. [Storage rate card](https://nebius.com/prices) lists standard objects at $0.0147/GiB-month and $0.015/GiB egress. [Nemotron 3.5 Super VL](https://nebius.com/models/nvidia/Nemotron-3.5-Super-VL) lists $0.30 per million uncached input tokens and $0.90 per million output tokens. This example does not lock the model choice.

One host costs 4 × 0.015 + 16 × 0.0045 = **$0.132/hour**. Count all agent branches, reviews and retries in token volume. Assume disks and objects persist the full month, even when the VM stops.

| Scenario | VM hours and cost | SSD GiB and cost | Object GiB and cost | Object egress GiB and cost | Input/output million and cost | Total |
| --- | --- | --- | --- | --- | --- | --- |
| Local offline with fixtures | 0 | 0 | 0 | 0 | 0 | $0 incremental cloud |
| Intermittent rehearsal | 80 · $10.56 | 100 · $7.10 | 100 · $1.47 | 10 · $0.15 | 10/2 · $4.80 | **$24.08** |
| Continuous demo | 730 · $96.36 | 100 · $7.10 | 100 · $1.47 | 10 · $0.15 | 10/2 · $4.80 | **$109.88** |
| Pilot cloud equivalent | 1,460 · $192.72 | 200 · $14.20 | 500 · $7.35 | 50 · $0.75 | 50/10 · $24.00 | **$239.02** |

These are illustrative resource subtotals before credits, taxes, additional snapshots, redundancy, object requests, provider-specific transfer charges, domains, observability, CI, support, local electricity and operations. Dedicated GPUs are excluded. Another 100 GiB of standard objects adds $1.47/month before transfers. Another 10M/2M tokens adds $4.80 at the stated rates. Budget separately for the entire judging window. A rehearsal-only VM schedule would interrupt access.

Estimate imagery size from AOI area, pixel grid, selected bands, bytes per pixel, accepted scenes and measured compression plus masks, overviews and retained versions. Measure a pilot sample before selecting lifecycle tiers. Start with spatial windows and cached aggregates. Set spend alerts at 50%, 80% and 95% of an approved cap, throttle nonessential jobs first and protect judging capacity.

## Release and recovery plan

1. Pin locks and images, test migrations against a restored copy, scan dependencies and image contents, export a software inventory and verify locale catalogs. Promote the same reviewed build across environments.
2. After deployment approval, back up the DB and manifest, run backward-compatible migrations, deploy one revision, verify health and readiness, then replay a synthetic decision. Restore the previous image and compatible schema pointer if verification fails. Use tested recovery for destructive schema changes.
3. Trace tenant-safe request and job IDs, queue age, failed jobs, data freshness, invalid geometries, API and tile latency, provider errors, spend, approval failures and model drift. Avoid identifiable labels. Alert on missing backups and stale snapshots.
4. Proposed pilot recovery objectives are a maximum 24 hours of lost data and restoration within four hours. Use daily encrypted database backups, object versioning and an independent protected copy of manifests, artifacts and required configuration. Test restoration into isolation, verify scoped access, counts and digests, then reconcile pending work before enabling writes. Record elapsed time and last recoverable timestamp. Revisit objectives before handling live transactions.

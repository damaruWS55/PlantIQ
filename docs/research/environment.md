# Environment and compatibility review

Observed on 2026-12-27 in D:\PlantIQ. Initial enumeration including hidden files returned zero entries. Both Git status and root discovery reported no repository. Local initialization created an empty repository on the configured default branch (master), with no remotes. There was no earlier implementation, manifest, lockfile, CI configuration or test suite to assess.

## Workstation snapshot

| Area | Observation | Consequence |
| --- | --- | --- |
| Host | Windows 11 Home x64 build 26300, PowerShell 7.6.9, i5-13420H (8 cores, 12 threads) | Rehearse Linux deployment in CI or a separate development host. |
| RAM and storage | 7.66 GiB visible, 0.71 GiB free at sampling. D had 80.54 GiB free, C had 2.38 GiB | Close heavy workloads, limit concurrency, keep environments, caches and data off C where possible. Check actual headroom first. |
| GPU | GeForce RTX 3050 Laptop, 4096 MiB | Keep local tests CPU-first. No assumption of local large-model capacity. |
| Tools | Git 2.53.0.windows.2, GitHub CLI 2.97.0, Node 20.20.2, npm 10.8.2, Python 3.10.0, uv 0.12.13 | No repository-specific toolchain. pnpm resolves to a fallback shim. No verified project pnpm installation. |
| Services | WSL reported zero distributions. Docker, Podman, psql, redis-server and gdalinfo absent from PATH. No matching Docker, PostgreSQL or Redis services returned | Local Compose and database integration remain unverified. PATH absence alone cannot exclude other installations. |
| Python environment | Default interpreter lists SQLAlchemy 2.0.51, Alembic 1.20.0, Pydantic 2.13.4 and LangGraph 1.2.9. No FastAPI, Prefect, GeoPandas, Rasterio, GDAL, pytest, Shapely or DuckDB in that metadata check | Avoid inheriting global packages. No imports, dependency solve or builds tested. |

## Compatibility decisions to test

The [Next.js installation guide](https://nextjs.org/docs/app/getting-started/installation) gives Node 20.9 as the minimum. Installed Node exceeds the minimum but [Node release status](https://nodejs.org/en/about/previous-releases) lists 20 as EOL. [Python 3.10 has ended support](https://devguide.python.org/versions/). [Prefect](https://docs.prefect.io/v3/get-started/install) requires at least 3.11 and [Rasterio 1.5+](https://pypi.org/project/rasterio/) specifies Python 3.12+, NumPy 2+ and GDAL 3.8+. These are real conflicts with the current interpreter.

| Stage | Proposed minimum | Proof before expanding |
| --- | --- | --- |
| P1 web | Supported Node 24 LTS patch, npm lock, Next.js App Router, TypeScript, next-intl, Tailwind. Adopt selected shadcn/ui components as needed | Install from lock twice, production build and render all locales. Check React peer requirements and server/client boundaries. Add TanStack Query for shared interactive caching when needed, with tenant keys. |
| P1 API | Isolated Python 3.12 patch under uv, FastAPI, Pydantic 2, SQLAlchemy 2, Alembic and psycopg. PostgreSQL 17 with matching supported PostGIS 3.x build as a candidate pair | Lock exact versions after resolution. Verify extension versions, geometry round trip, migrations, row policies under the application role and rollback on a disposable real database. No SQLite substitute for spatial or isolation tests. |
| P2 UI/UX and frontend | Reuse the P1 web stack, theme tokens, catalogs and browser harness | Check responsive layouts, keyboard navigation, role visibility and translated states with labelled frontend fixtures. Keep backend contracts unchanged. |
| P3 data | Prefect 3 flows, PyArrow, Parquet, DuckDB, S3-compatible storage. Prefer one dataframe engine per transformation | Use Pandas for existing scientific interfaces or Polars for measured batch needs. Test schema, time zone and null round trips. Add dbt when shared SQL models need independent testing and lineage. |
| P4 geospatial | GeoPandas, Shapely, Rasterio and compatible GDAL/PROJ libraries in a pinned worker image. MapLibre GL JS client, STAC catalog access, PostGIS MVT | Compare CRS, nodata, array types, GEOS and raster drivers across CI and deployment. Avoid mixing unrelated system GDAL and wheel libraries. Add TiTiler capabilities only if dynamic rendering justifies them. |
| P5–7 analytics | Apache ECharts client and accessible tabular views. Scikit-learn baselines, MLflow experiment records | Benchmark one of XGBoost or LightGBM at a time. Optuna within training folds only. Use SHAP if users need local explanations. Gate PyTorch on data, compute and measured advantage. |
| P8–9 intelligence | LangGraph, typed tool clients, hybrid retrieval in tenant-filtered PostgreSQL. OR-Tools for discrete decisions and SciPy for sampling | Test checkpoint replay, provider schemas and retrieval recall. Use LangChain only where it removes adapter duplication. Evaluate Pyomo with a licensed compatible solver if the problem needs its algebraic modeling. |
| Cross-cutting | Pytest, Playwright, GitHub Actions, Docker and Compose when a suitable runtime is available | Use database-backed job status first. Introduce Redis for demonstrable shared rate-limit, cache or queue needs. Instrument correlation IDs early, then OpenTelemetry, Prometheus and Grafana as deployment justifies them. |

These are compatibility hypotheses beyond the cited constraints. Verify maintenance status, exact package combinations, licenses, wheels and container digests at each phase. Separate dependency groups for API, workers and tests avoid loading the geospatial and ML stack into web requests.

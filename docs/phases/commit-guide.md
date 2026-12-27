# Committing Phase 1 from PowerShell 7

The repository already has a main branch and an origin remote. Run commands one step at a time. The examples use the actual Phase 1 paths. Check for new edits first.

## 1. Inspect

```powershell
Set-Location D:\PlantIQ
git status --short --branch --untracked-files=all
git branch --show-current
git remote -v
git diff
```

Expect main and the PlantIQ origin. A double question mark means a file has never been staged. Plain git diff only displays changes to tracked files that are still unstaged.

## 2. Check locally

```powershell
pwsh -NoProfile -File .\scripts\local.ps1 test
pwsh -NoProfile -File .\scripts\local.ps1 browser
```

The browser test requires both local servers. See the [setup instructions](../../README.md). If the login test hits the per-minute limit after repeated runs, wait for the next window. Review any failure before committing.

## 3. Select and review the changes

```powershell
git add -- .gitattributes .gitignore .github/workflows/ci.yml apps/backend apps/web locales scripts/local.ps1
git add -- AGENTS.md README.md ROADMAP.md SECURITY.md CHANGELOG.md docs/adr docs/hackathon/compliance.md docs/phases
git diff --cached --stat
git diff --cached --check
git diff --cached --name-only
git diff --cached -- . ':(exclude)apps/backend/uv.lock' ':(exclude)apps/web/package-lock.json'
```

The index is the set of changes that will be committed. Keep both lockfiles. Exclude .local, credentials, .env, node_modules, .venv, .next and browser results. Inspect any unexpected paths, especially if another change arrived since Phase 1.

To remove a file from the planned commit while preserving its contents, use `git restore --staged -- path/to/file`. After further edits run git add again for the intended files.

## 4. Create a local commit

```powershell
git commit -m "feat: establish PlantIQ tenant access, PostGIS and multilingual workspace"
git show --stat --oneline HEAD
git status --short --branch
```

This saves a local snapshot. It does not upload files.

## 5. Publish only when ready

```powershell
git fetch origin
git status --short --branch
git push origin main
git status --short --branch
git rev-parse HEAD
git ls-remote origin refs/heads/main
```

If main is behind or diverged, inspect `git log --oneline --left-right HEAD...origin/main` and reconcile before pushing. Avoid force pushes. After a successful push, the two commit IDs should match. Inspect the GitHub Actions run separately.

# Committing Phase 1 from PowerShell 7

Run commands one step at a time from the PlantIQ worktree. This walkthrough targets the existing `phase-1` branch and its matching branch on `origin`.

## 1. Inspect

```powershell
Set-Location D:\PlantIQ
git status --short --branch --untracked-files=all
git branch --show-current
git fetch origin phase-1
git status --short --branch
git diff
```

Check that the current branch is `phase-1` and the upstream is `origin/phase-1`. If another branch is active, inspect and preserve its changes before switching. A double question mark means a file is untracked. Plain `git diff` shows unstaged changes to tracked files.

## 2. Check locally

```powershell
pwsh -NoProfile -File .\scripts\local.ps1 test
pwsh -NoProfile -File .\scripts\local.ps1 browser
```

The browser test requires both local servers. See the [setup instructions](../../README.md). If the login test hits the per-minute limit after repeated runs, wait for the next window. Review any failure before committing.

## 3. Select and review the changes

```powershell
git add -- .gitignore CHANGELOG.md README.md ROADMAP.md SECURITY.md scripts/local.ps1
git add -- apps/backend/migrations/versions/0003_password_reset.py apps/backend/src/plantiq apps/backend/tests/test_api.py
git add -- apps/web/app apps/web/tests/access.spec.ts locales
git add -- docs/adr/004-pilot-identity.md docs/hackathon/compliance.md docs/phases docs/research
git diff --cached --stat
git diff --cached --check
git diff --cached --name-only
git diff --cached -- . ':(exclude)apps/backend/uv.lock' ':(exclude)apps/web/package-lock.json'
```

The index is the set of changes that will be committed. The examples select the areas touched by the recovery, workspace and roadmap revision. Narrow them to individual files if a directory contains unrelated edits. Exclude .local, credentials, client_secret*.json, .env, node_modules, .venv, .next and browser results. An ignore rule cannot remove a secret already in the commit history.

To remove a file from the planned commit while preserving its contents, use `git restore --staged -- path/to/file`. After further edits run git add again for the intended files.

## 4. Create a local commit

```powershell
git commit -m "feat: add local password recovery, refine workspace preferences and revise roadmap"
git show --stat --oneline HEAD
git status --short --branch
```

This saves a local snapshot. It does not upload files.

## 5. Publish only when ready

```powershell
git fetch origin phase-1
git status --short --branch
git log --oneline origin/phase-1..phase-1
git push origin phase-1:phase-1
git status --short --branch
git rev-parse phase-1
git ls-remote origin refs/heads/phase-1
```

The left side of `phase-1:phase-1` identifies the local source and the right side identifies the remote destination. If the local branch is behind or diverged, inspect `git log --oneline --left-right phase-1...origin/phase-1` and reconcile before pushing. Avoid force pushes. After a successful push, the two commit IDs should match. Inspect the GitHub Actions run separately.

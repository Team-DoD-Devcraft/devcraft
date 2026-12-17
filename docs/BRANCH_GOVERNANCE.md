# Frontend Branch Governance & Integration Strategy (`Team-DoD-Devcraft/devcraft`)

## Observed Baseline (Verified)

| Branch | Latest Commit | Protection Status | Contents |
|---|---|---|---|
| `main` (default) | `b5f5c01` | Ruleset `25540886` active (PR + CODEOWNERS, 0 CI checks) | Scaffold only (`.gitignore`, `README.md`, `docs/`) — lacks app source, `.github/workflows/frontend-ci.yml`, and `CODEOWNERS` |
| `develop` | `48a6b95` (remote) / `28d4a60` (local) | **Unprotected** (`prot=false`) | Authoritative React/Vite application, `package.json`, `Dockerfile`, `.github/workflows/frontend-ci.yml`, and target for open PRs `#11`, `#15`, `#16`, `#17` |

*(Open PR `#14` targets `main` with team-only CODEOWNERS `@Team-DoD-Devcraft/frontend-team`, which allows PR self-review traps unless explicit primary/backup owners are designated.)*

## Strategy Options

### Option A — Dual-Branch GitFlow (`develop` integration + `main` release)
- **How it works:** Keep `develop` as the active integration branch for feature PRs and promote tested snapshots from `develop` → `main` via release PRs.
- **Required ruleset change:** Duplicate Ruleset `25540886` onto `refs/heads/develop` (PR required, 1 approval, CODEOWNERS, force-push/deletion block, plus required check `Test, Typecheck, Lint & Build` after verification).
- **Pros:** Zero disruption to open PRs (`#11`, `#15`, `#16`, `#17`) currently targeting `develop`.
- **Cons:** Ongoing sync drift risk between `develop` and `main` (currently `main` has no source code or Dependabot visibility on default branch); Dependabot scans `default_branch` (`main`) unless switched.

### Option B — Single Integration Branch (`main` with feature branches)
- **How it works:** Merge open PRs on `develop` (`#11`, `#15`, `#16`, `#17`, `#18`), open one controlled release PR `develop` → `main` with human Owner approval, then archive/close `develop` and standardize `devcraft` on `main` + feature branches (matching all backend repositories).
- **Pros:** Eliminates `main` vs `develop` drift, enables Dependabot Alerts on the authoritative lockfile (`default_branch: main`), and unifies org workflow.
- **Cons:** Requires Owners to coordinate merging or retargeting any remaining active feature branches targeting `develop`.

## Recommendation

1. **Immediate (Interim):** Protect **`develop`** immediately with a ruleset matching `main` (requiring PR + 1 approval, force-push block, deletion block; enforce `Test, Typecheck, Lint & Build` once confirmed) so active development is not unprotected.
2. **Short-Term Target (Option B after landing in-flight PRs):** Once open PRs targeting `develop` are reviewed and merged, merge `develop` → `main` via an approved PR so `main` becomes the single authoritative protected integration branch.

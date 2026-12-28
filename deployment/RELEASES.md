# DevCraft production releases

A candidate belongs to one build of one repository. A release is the complete image set in `deployment/approved-release.json` on the protected central `main` branch. A maintainer proposes that file in a pull request. Merging the reviewed manifest makes the release available. Only an operator on the laptop can stage, deploy or roll it back. The first real manifest is generated after the first successful publications. Editors and external validators can use the [release JSON schema](release.schema.json).

## Configure GitHub once

1. Enable GitHub-hosted Actions for all three repositories. In **Settings → Actions → General**, use read-only default workflow permissions, disable sending write tokens or secrets to fork PR workflows and allow the pinned actions from `actions` and `docker` in the workflows. Leave approval of pull requests by Actions disabled.
2. In each repository create **Settings → Environments → image-publishing**. Require an independent reviewer, prevent self-review, restrict deployments to the branch `main` and disallow administrator bypass where supported. Confirm the repository plan and visibility support enforced reviewers before enabling publishing. The jobs declare `contents: read` and `packages: write`. Allow Actions to create packages in the organization. For an existing package grant the corresponding source repository write access under **Package settings → Manage Actions access**. Keep the existing visibility and access policy.
3. Protect each actual default branch (`main` in all three inspected remotes). Require pull requests, independent review, dismissal of stale approvals, successful validation and image-check jobs, and review of the most recent push. Restrict bypass, direct pushes, force pushes and deletion. In the central repository require code-owner review of the manifest, workflows and deployment tooling, and the `release-controls` check. Its existing wildcard CODEOWNERS entry covers deployment files. Set required checks from the names GitHub reports after their first run. The approval check belongs on the merged production branch even if development normally uses `develop`.
4. Keep credentials for production exclusively on the deployment hosts. The Arena CI contract test reads a pinned revision of the frontend using its existing sibling checkout. Confirm hosted PR jobs can read that revision with the read-only workflow token. A private cross-repository checkout may require a separately reviewed distribution of the frontend test fixtures. Keep that check blocking if access is unavailable.
5. Give the operator read access to central Git and the required packages. Configure Git Credential Manager or an already authorized SSH key for Git. For private GHCR pulls, use a Docker Desktop credential helper and a PAT **classic** with only `read:packages`, package read access and organization SSO authorization when applicable. In the same Windows account that runs elevated lifecycle commands, use `docker login ghcr.io -u YOUR_GITHUB_LOGIN` and paste the token at the hidden password prompt. Use the evaluator's own read-only credentials and supported Linux credential helper when a worker pull is authorized. Confirm a credential helper is configured before logging in. GitHub CLI authoring access for reviewers is separate from the laptop's pull credentials.

GitHub documents the publishing token and cross-repository package grants. Docker documents BuildKit's Actions cache and access boundaries. [GitHub publishing guide](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images) · [GHCR authentication and package access](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry) · [Docker Actions caching](https://docs.docker.com/build/ci/github-actions/cache/)

## Develop and build candidates

Use a feature branch and open a PR. Hosted CI installs the npm lockfile, runs the repository's checks and validates Linux amd64 Docker builds. Auth runs its standalone CI suite. Arena runs its frontend contract tests, lint, typecheck, tests and build. The frontend jsdom tests require an absolute loopback Arena URL for their mocked requests. Its production image uses the Dockerfile's same-origin settings. For an equivalent local frontend test in PowerShell:

```powershell
$env:VITE_ARENA_API_URL = 'http://127.0.0.1:5003'
try { npm.cmd test } finally { Remove-Item Env:VITE_ARENA_API_URL }
```

After the relevant code **and existing deployment prerequisites** have been reviewed and merged, a maintainer dispatches the CI workflow on main. This includes the Auth healthcheck file, production Dockerfiles and current lifecycle scripts that were uncommitted in the inspected worktrees. Hosted validation and Docker checks precede environment approval and publishing. The publisher labels each image with its source repository and exact SHA, uses a unique SHA/run/attempt tag, and records BuildKit's registry digest in a `candidate-*` artifact. Base tags may move between builds. The artifact identifies the exact image produced by that run.

For the **first publication**, use these commands from an authenticated GitHub CLI installation. Run them only after approval to publish. Later, dispatch just the repositories for which you want new candidates.

```powershell
$org = 'Team-DoD-Devcraft'
gh workflow run frontend-ci.yml -R "$org/devcraft" --ref main
gh workflow run ci.yml -R "$org/devcraft-auth-backend" --ref main
gh workflow run ci.yml -R "$org/devcraft-debug-arena-backend" --ref main
```

Review the three dispatched runs, their source SHAs and environment approvals. In **Actions**, record the successful run IDs. Alternatively, use the following lookup for each repository:

```powershell
foreach ($repo in 'devcraft','devcraft-auth-backend','devcraft-debug-arena-backend') {
    gh run list -R "$org/$repo" --branch main --event workflow_dispatch --limit 5 --json databaseId,headSha,conclusion,url
}
```

## Bootstrap the first release

Work in a **separate clean central clone** of the reviewed control code. Retain the running installation and its dirty worktrees. Use Windows PowerShell 5.1. Install GitHub CLI on the release-authoring machine if needed.

```powershell
git clone https://github.com/Team-DoD-Devcraft/devcraft.git devcraft-release-review
Set-Location devcraft-release-review
$release = 'r' + [datetime]::UtcNow.ToString('yyyyMMdd-HHmmss')
git switch -c "release/$release" origin/main
$receipts = New-Item -ItemType Directory (Join-Path $env:TEMP ("devcraft-" + $release))
$org = 'Team-DoD-Devcraft'
$gatewayRun = Read-Host 'Successful reviewed frontend run ID'
$authRun = Read-Host 'Successful reviewed Auth run ID'
$arenaRun = Read-Host 'Successful reviewed Arena run ID'
foreach ($item in @(
    @('devcraft',$gatewayRun,'gateway'),
    @('devcraft-auth-backend',$authRun,'auth'),
    @('devcraft-debug-arena-backend',$arenaRun,'arena'),
    @('devcraft-debug-arena-backend',$arenaRun,'worker')
)) {
    gh run download $item[1] -R "$org/$($item[0])" -n "candidate-$($item[2])" -D $receipts.FullName
    if ($LASTEXITCODE) { throw "Candidate download failed for $($item[2])." }
}
$runtime = Read-Host 'Certified learner Docker image ID, including sha256:'
.\deployment\scripts\new-release.ps1 -Release $release -CandidateDirectory $receipts.FullName -RuntimeImageId $runtime
Get-Content deployment/approved-release.json
```

Review every source SHA and digest against the successful run, API and websocket contracts, JWT issuer/audience/signing key, worker protocol, runtime pin and database/volume schema. Verify old and new versions can coexist through sequential replacement and rollback. Check the proposed set together in an isolated staging deployment with test data. The single supported contract value, `devcraft-v1-backward-compatible`, is the reviewer's assertion of those conditions. Changes requiring an ordered migration, changed secrets or host/network configuration require separate maintenance approval.

### Verify the evaluator before approval

The evaluator worker's OCI registry digest and the learner runtime's local Docker image ID identify **different objects**. Obtain the certified ID from the existing Arena configuration and compare it to the deployed learner image on the VM and to the currently certified revisions through the existing curator process. Retain the learner runtime. The Arena pipeline also builds a runtime candidate. Ordinary promotion ignores it.

Use the existing private authenticated administrative channel or Hyper-V console on **DevCraft-Evaluator**. Sign in as the rootless service account. Transfer `verify-evaluator.sh` from the reviewed checkout. The following commands use Bash and the values from the proposed manifest. They inspect the running worker and produce an identity receipt only after the registry image and the local worker match.

```bash
unset DOCKER_CONTEXT
export DOCKER_HOST="unix:///run/user/$(id -u)/docker.sock"
docker info --format '{{json .SecurityOptions}} {{.CgroupDriver}} {{.CgroupVersion}}'
docker ps --format '{{.Names}}'
read -r -p 'Existing running worker container: ' worker
read -r -p 'Proposed worker image@sha256 reference: ' worker_ref
read -r -p 'Proposed worker source SHA: ' worker_sha
read -r -p 'Certified learner Docker image ID: ' runtime_id
docker pull --platform linux/amd64 "$worker_ref" &&
  bash verify-evaluator.sh "$worker" "$worker_ref" "$worker_sha" "$runtime_id" > evaluator.json
```

**If verification fails, stop the promotion.** An existing locally built worker may differ from the first published worker. Its local image ID cannot supply a historical GHCR digest. Bootstrap then requires an explicitly approved evaluator maintenance window. Drain active evaluations, retain the existing worker by image ID and preserve its launch definition and private security configuration. Review and test the candidate against the pinned runtime with trusted reference and starter evaluations. If the VM operator has a verified Compose definition, set **only** its worker image reference to the reviewed digest, then use its existing project directory and service:

```bash
# In the existing VM worker project, with its original files, env and project name.
read -r -p 'Existing Compose worker service: ' service
docker compose config --quiet &&
  docker compose up -d --no-deps --no-build --pull never "$service"
```

Verify the same private listening address, TLS trust, HMAC, cgroup limits, firewall, identity, rootless socket and learner isolation. Run the receipt command against the resulting worker. If the host uses systemd, a native worker, or another launch definition, the service owner must provide and review its actual replacement and recovery commands. The Windows controller has no VM deployment credentials or equivalent launch definition. Keep the release blocked until those prerequisites are satisfied. Never point the worker at Docker Desktop.

Transfer **only the successful nonempty receipt** through the authenticated operator channel to `deployment/.state/evaluator.json` in the laptop's production checkout. Restrict the state directory to the trusted operator and administrators. The receipt is operator evidence as of that verification. Reverify after any VM maintenance. Windows continuously checks actual local Compose images during planning and checks authenticated worker connectivity at readiness. It has no remote image-inspection authority.

### Promote and install

After compatibility and evaluator approval, submit the manifest PR from the release-authoring clone. These are operator commands for the authorized release, not part of local validation.

```powershell
git add -- deployment/approved-release.json
git commit -m "Promote DevCraft $release"
git push -u origin "release/$release"
gh pr create --base main --title "Promote DevCraft $release" --body "Review candidate run IDs, exact SHAs/digests, staging results, evaluator verification and backward compatibility before merging."
```

Attach the evidence to the PR, obtain independent approval and merge through the protected branch. On the laptop install the **reviewed lifecycle and release scripts together**. Keep the existing env files, secrets, VM and Docker volumes. Run from the production `devcraft` directory:

```powershell
.\deployment\scripts\install-shortcuts.ps1 -NoPause
.\deployment\scripts\check-updates.ps1 -NoPause
.\deployment\scripts\deploy-update.ps1 -NoPause
# If staged, when you want to bring the public server online:
.\deployment\scripts\start-server.ps1 -NoPause
.\deployment\scripts\server-status.ps1 -NoPause
```

Before the first replacement the controller verifies the running legacy stack, inspects each container's actual image ID and retains it under a local rollback tag. A stopped installation first starts its known configuration privately on the next manual Start. It then applies the staged release and enables the foreground Funnel after readiness. Keep the original local images available until this bootstrap has completed. No fabricated registry references are used.

## Subsequent releases and recovery

Start a fresh promotion branch from current central main. The collector compares all three main revisions with their approved source SHAs. It skips a central change confined to the approval manifest, so promoting Auth alone does not trigger a new gateway. It prints the exact dispatch commands for missing approved builds. After those succeed, rerun collection, then generate the proposal. The collector can also replace the four manual artifact downloads during first bootstrap.

```powershell
$release = 'r' + [datetime]::UtcNow.ToString('yyyyMMdd-HHmmss')
$receipts = Join-Path $env:TEMP ("devcraft-" + $release)
.\deployment\scripts\collect-release-candidates.ps1 -CandidateDirectory $receipts
# Continue only after collection succeeds. For first bootstrap also supply -RuntimeImageId.
.\deployment\scripts\new-release.ps1 -Release $release -CandidateDirectory $receipts
```

The proposal carries forward the verified worker and runtime. A release can contain different source SHAs for Arena and its retained worker. For an intentional rebuild at the same source SHA, use the individual receipt download procedure with the specifically approved run.

- **Check DevCraft Updates** fetches only central main into a dedicated local Git reference, validates the manifest and compares the current release and actual Docker image IDs. It can run with Docker offline, in which case drift is checked at Start. Before bootstrap it reports the absence of a promoted manifest.
- **Deploy DevCraft Update** stages while stopped and uses the lifecycle mutex while running. It pulls changed images, checks OCI source/revision labels, verifies rollback images, disables Funnel and recreates changed services with `--no-deps --no-build --pull never`. Auth precedes Arena and gateway. With a retained gateway, an Auth replacement reloads Nginx to refresh the static Auth upstream. Arena routing already uses Docker DNS. Healthy no-change plans avoid pulls and recreation.
- **Readiness** covers all three container health checks, gateway-routed Auth and Arena readiness, anonymous rejection on their protected identity endpoints, unchanged Auth public signing key, unchanged discovered public origin and an authenticated HTTPS/HMAC call from Arena to the evaluator. Live user passwords are unnecessary.
- **Rollback DevCraft Release** cancels a staged release, or selects the previous successful snapshot. It also stages while stopped. A failed replacement restores the affected services, verifies their image identities and health, and reopens a previously active Funnel only after recovery. An unresolved failure leaves public access closed. Resolve the cause and use manual Start to recover the last verified release after an interrupted transaction.
- **State and retention** live in ignored `deployment/.state/releases.json`, its atomic backup and the evaluator receipt. Keep these files, the previous immutable package versions and the local bootstrap tags. Avoid image pruning or package retention policies that remove rollback candidates. The state file holds current, previous, staged, in-progress status, successful history and verified local image IDs. The `local-bootstrap` entry carries only local image refs. Protect the operator account and local state backups.
- **Database and configuration** remain shared across versions. Image rollback leaves MongoDB records, indexes, revisions, upload volume contents, certificates and deployment configuration at their current versions. Use backward-compatible expand/contract changes throughout the rollback window. An irreversible data migration needs separate backups, restore testing and a maintenance plan.
- **Evaluator changes** are blocked by the promotion check and Windows deployment controller. runtime or worker maintenance requires a separately reviewed transition with its own acceptance and fallback. The existing recertification program supports a specific old/new runtime pair. Check the pair, drain pinned sessions, inventory revisions, dry-run, obtain explicit database-owner approval before applying, and repeat the inventory. Use the reviewed Arena image by digest with the existing isolated environment. The established commands are `npm run challenges:recertify` and, only after separate approval, `npm run challenges:recertify -- --apply`. See the Arena repository's `docs/CHALLENGE_MANAGEMENT_API.md` for session handling, evidence and restart semantics. A newly built runtime is never selected through an ordinary deployment.

Run the offline regressions with `powershell -NoProfile -File deployment/scripts/test-releases.ps1` and `powershell -NoProfile -File deployment/scripts/test-server-management.ps1`. The production host remains manually started and stopped throughout the release lifecycle.

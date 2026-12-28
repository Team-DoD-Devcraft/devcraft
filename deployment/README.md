# DevCraft single-server deployment

This directory deploys the frontend, Central Auth, and Debug Arena behind one
localhost-only gateway. It uses the existing cloud MongoDB databases only; no
MongoDB or Redis container is created.

For production builds, first migration, selective updates, recovery and rollback,
follow the [release runbook](RELEASES.md). The local build examples below are
for development fixtures and the original installation.

## Evaluator boundary

The Arena API no longer invokes Docker. It sends a narrowly validated,
HMAC-authenticated evaluation request to an external evaluator worker. The
worker is not in this Compose file, has no gateway route, and receives no
MongoDB, JWT, SMTP, or application credentials. The worker retains the
existing learner-container protections: no network, read-only filesystem,
all capabilities dropped, non-root user, CPU/memory/PID limits, deadlines,
output limits, hidden-test separation, and cleanup.

The worker must run on a separately managed rootless Docker engine or a
dedicated VM/runtime boundary. A worker container connected to the shared
Docker Desktop socket is not acceptable. On this Windows laptop, the
prerequisite is a dedicated WSL2 distro/VM with rootless Docker, cgroup v2,
user namespaces, `slirp4netns`, and `fuse-overlayfs`; Docker Desktop's shared
socket must not be used. The worker can run natively in that distro or use the
worker image with only that dedicated rootless engine socket available.

Until that boundary exists, Arena may be built and its API can be configured,
but it must not be started for evaluation integration. The client fails closed
with an infrastructure result when the worker is unavailable; no life is
deducted.

## Configuration

From this directory:

```powershell
Copy-Item .env.example .env
New-Item -ItemType Directory -Force env, secrets | Out-Null
Copy-Item env/auth.env.example env/auth.env
Copy-Item env/arena.env.example env/arena.env
```

Fill the two env files with deployment values without printing or committing
them. Preserve the existing `devcraft_auth` and `devcraft_debug_arena`
database contracts. Provide these secret files with restrictive permissions:

- `jwt-private-key.pem` — existing RSA signing key; do not rotate it here.
- `auth-tls-key.pem`, `auth-tls-cert.pem`, and `auth-ca.pem` — internal Auth TLS material. The server certificate needs a `DNS:auth` subject alternative name. Mount the CA that issued it (or the corresponding trust chain). Auth's image healthcheck uses this CA, verifies `auth` over loopback, and requires HTTP 200 with JSON `status` equal to `ready`. Standalone containers can set `AUTH_CA_FILE` to the mounted CA path if it differs from `/run/secrets/auth_ca`.
- `evaluator-worker-shared-secret.txt` — random 32+ character secret shared only by Arena and the worker.

Set `EVALUATOR_RUNTIME_DIGEST` to the evaluator's Docker image ID as described
below. The Arena URL must be the private
worker `/evaluate` endpoint. Use HTTPS for staging/production; local HTTP is
allowed only for loopback development testing.

The gateway and backend service networks remain internal. A gateway-only
bridge with masquerading disabled carries the `127.0.0.1` port mapping. Auth
and Arena each have their own outbound bridge. For destination filtering, apply
egress rules at the host or upstream firewall. Allow DNS (including MongoDB
SRV/TXT lookups) and the configured MongoDB nodes and ports from both bridges.
Allow the configured SMTP host and port from the Auth bridge, and the private
evaluator host and port from the Arena bridge. Account for MongoDB node address
changes when maintaining those rules. Verify private DNS, the worker's route and
TLS trust, and the MongoDB allowlist on the deployment host.

## Build and validate without starting applications

```powershell
docker compose config --quiet
docker compose build gateway auth arena
docker build -f ../../devcraft-debug-arena-backend/Dockerfile.evaluator `
  -t devcraft-arena-evaluator:local ../../devcraft-debug-arena-backend
docker build -f ../../devcraft-debug-arena-backend/Dockerfile.evaluator-worker `
  -t devcraft-arena-evaluator-worker:local ../../devcraft-debug-arena-backend
```

On the build engine, record the image ID and export the tagged runtime image.

```powershell
docker image inspect --format '{{.Id}}' devcraft-arena-evaluator:local
docker image save --output evaluator.tar devcraft-arena-evaluator:local
Get-FileHash evaluator.tar -Algorithm SHA256
```

Transfer the archive to the dedicated worker host. As the rootless Docker user,
point at its Unix socket and check the ID after loading.

```sh
export DOCKER_HOST="unix:///run/user/$(id -u)/docker.sock"
unset DOCKER_CONTEXT
docker info --format '{{json .SecurityOptions}} {{.CgroupDriver}} {{.CgroupVersion}}'
sha256sum evaluator.tar
docker image load --input evaluator.tar
docker image inspect --format '{{.Id}}' devcraft-arena-evaluator:local
```

Verify the archive checksum before loading and compare the image IDs afterward.
Use the same platform and Docker image-store backend if the engines report
different ID types. Set `EVALUATOR_RUNTIME_DIGEST` in both Arena and the worker
to the confirmed `sha256:…` image ID and check it against the ID used to certify
the deployed revisions. The worker compares the pin with the ID resolved from
`EVALUATOR_IMAGE` and runs that ID with `--pull=never`.

Before serving evaluations, confirm `docker info` reports `rootless`, the
`systemd` cgroup driver and cgroup v2. Verify the worker user has delegated CPU,
memory and PID controllers. Keep the worker on the private network and run the
evaluator without published ports.

## Deployment startup

Use isolated service fixtures for smoke tests. The following commands are for
an authorized deployment after the dedicated worker is running privately and
its TLS and secret settings match `env/arena.env`.

```powershell
docker compose up -d auth arena gateway
docker compose ps
Invoke-WebRequest http://127.0.0.1:8080/health
Invoke-WebRequest http://127.0.0.1:8080/api/auth/health
docker compose logs --tail=100 auth arena gateway
docker compose down
```

The only published port is `127.0.0.1:8080`. Arena, Auth, the worker, the
evaluator runtime, MongoDB, and the Docker daemon are not publicly exposed.
Run repository tests with their isolated fixtures, never with deployment env
files pointing at live databases.

## Resources, rollback, and migration

Compose caps gateway at 256 MiB and 0.5 CPU, Auth at 384 MiB and 1 CPU, and Arena
at 512 MiB and 1 CPU. Auth uses one libuv worker thread to leave memory for
requests while running password hashing, which uses about 128 MiB per operation.
These caps leave room for the worker and evaluator on the laptop. Each evaluator
remains capped at 128 MiB, 0.5 CPU, 32 PIDs, and 3 seconds.

On the release-managed laptop use `scripts/rollback-release.ps1`. It preserves
the upload volume and restores the previous verified application images.

### Mentor CV backups and migration

Auth stores CVs in `auth_uploads`, mounted at `/var/lib/devcraft-auth/mentor-cvs`.
A newly initialized volume inherits owner `1000:1000` and mode `0700` from the
Auth image. Existing volumes retain their permissions. Check the directory on
the intended deployment with `docker compose exec auth ls -ldn /var/lib/devcraft-auth/mentor-cvs`.
Auth writes PDFs with mode `0600`. MongoDB records refer to the original PDF
filenames, so preserve those names and the corresponding database records.

1. Schedule a maintenance window and stop all Auth writers. Identify the actual
   `auth_uploads` volume for the Compose project using `docker volume inspect`.
   For a pre-container deployment, identify the existing `CV_STORAGE_DIR`
   (default `uploads/mentor-cvs` relative to Auth's working directory).
2. Use a temporary helper with `--network none`, mount the source read-only at
   `/source`, and mount a restricted, encrypted backup directory at `/backup`.
   Run `tar -C /source -czf /backup/mentor-cvs.tar.gz .` in the helper. Record
   the archive checksum and verify the archive and its relative file paths
   before transfer. Keep a consistent backup of the corresponding MongoDB
   records using the cloud provider's backup workflow.
3. Restore the verified archive into a fresh, empty named volume on the
   destination. Mount only that volume writable and keep the backup read-only.
   Accept only regular CV files under the expected relative names. Set the
   directory and files to `1000:1000`, with `0700` on the directory and `0600`
   on PDFs. Verify file count and checksums, then verify Auth's runtime user can
   read a CV before switching traffic. Keep the original source and backup
   through verification and rollback.

For a Linux VPS, copy the Compose directory, immutable images, secrets, and
an encrypted uploads backup. Configure the cloud MongoDB allowlist, private
worker network/TLS, stable public gateway HTTPS hostname, and unchanged JWT
issuer/signing key. Validate on an alternate port before switching traffic.
Do not enable Tailscale Funnel until the worker boundary, TLS, backups,
monitoring, and rollback have been reviewed.

## Manual Windows server management

The repository includes portable PowerShell 5.1 management scripts under
`deployment/scripts`. They use the active ignored Compose environment and never
rebuild images during normal startup:

```powershell
.\deployment\scripts\start-server.ps1
.\deployment\scripts\stop-server.ps1
.\deployment\scripts\server-status.ps1
```

Run `configure-manual-start.ps1` once as an administrator after installing the
scripts. It sets the evaluator VM to manual Hyper-V startup and disables any
persistent Funnel configuration. Compose services use `restart: "no"`, so
DevCraft remains off after a Windows or Docker Desktop restart until Start is
clicked. Docker Desktop itself is not disabled because other projects may use
it.

The three Desktop shortcuts are created by:

```powershell
.\deployment\scripts\install-shortcuts.ps1
```

If the repository moves or shortcuts are deleted, run that command again from
the new checkout. Existing shortcuts continue to use the same script paths.

Copy `env/server-management.env.example` to the ignored
`env/server-management.env` only when initially configuring a new deployment;
preserve an existing runtime file. Its underscore-separated settings are read
directly, including `START_TIMEOUT_SECONDS`, the dedicated switch and adapter,
`EVALUATOR_ADAPTER_MAC`, subnet, host IP, worker IP and port. Populate the adapter
MAC from the dedicated VM adapter, not the Default Switch adapter. The active
Arena environment's `EVALUATOR_WORKER_URL` must match that configured static
HTTPS `/evaluate` target. There is no deployment IP fallback in the scripts.

Start validates the Internal switch, dedicated adapter MAC and attachment,
preferred host address/prefix, connected subnet route, and selected source
interface/address. Empty Hyper-V `IPAddresses` does not prevent startup.
Default Switch addresses and neighbor-table entries are never endpoint
sources. Start does not rewrite the endpoint, certificates or secrets.

Start uses bounded polls for VM startup/Saved restoration, network access,
Docker Engine, worker TLS and HMAC readiness, Tailscale initialization and DNS
discovery, Compose health, application readiness, and an authenticated HTTPS
request executed inside the actual Arena container. Ready components proceed
immediately. Native probes have timeouts as well; a final in-flight probe can
extend the polling deadline by its own timeout. Startup uses existing images
with `--no-build --pull never`. Start and Stop serialize lifecycle operations,
and Start can be retried after a partial failure.

Funnel is reset before starting DevCraft services and enabled only after every
readiness check succeeds. The script launches a hidden **foreground** Funnel
process and tracks its PID and creation time in ignored `deployment/.state/`.
Do not add `--bg`: [Tailscale documents that background Funnel resumes after
reboot](https://tailscale.com/docs/reference/tailscale-cli/funnel). Foreground
sessions require a new Start after reboot or a Tailscale restart. Run
`configure-manual-start.ps1` once to remove any legacy persistent configuration
before testing a reboot. No scheduled task, login entry or VM auto-start is
installed. Funnel reset clears this node's Serve/Funnel configuration, so this
workflow assumes that configuration is dedicated to DevCraft.

On startup failure the script closes the managed Funnel session and resets
Funnel. If reset fails it also attempts to stop the DevCraft gateway and reports
any cleanup failure. Stop closes public access first, stops only the three
DevCraft Compose services, and gracefully shuts down the evaluator VM. Docker
Desktop remains running by default. The optional idle shutdown setting requires
a successful query showing **no** running containers; container name prefixes
are not used to decide whether a workload is unrelated.

Status reports `STOPPED` for an offline VM and stopped services (including an
unavailable Docker Engine), `STARTING` for startup/restoration, `RUNNING` when
all readiness checks and the managed Funnel session pass, `DEGRADED` for a
partial deployment, or `FAILED` for a failed/interrupted startup in the current
Windows boot. `NoState`, missing `Self` and missing `Self.DNSName` are reported
as initializing/offline. Lifecycle records from previous boots are ignored.

Run the offline regressions in Windows PowerShell 5.1 without elevation:

```powershell
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File .\deployment\scripts\test-server-management.ps1
```

Full machine validation requires an administrator PowerShell window at the
repository root:

```powershell
.\deployment\scripts\configure-manual-start.ps1 -NoPause
.\deployment\scripts\start-server.ps1 -NoPause
.\deployment\scripts\server-status.ps1 -NoPause
.\deployment\scripts\stop-server.ps1 -NoPause
.\deployment\scripts\server-status.ps1 -NoPause
```

Expect `RUNNING`, then `STOPPED`. Start once more, restart Windows without
pressing Stop, and confirm the evaluator remains Off/Saved, DevCraft containers
remain stopped, and `tailscale funnel status` shows no public configuration.
Docker Desktop may independently start if configured for other workloads;
DevCraft services must stay stopped. Then use the existing Start shortcut and
confirm it reaches `RUNNING` without manually opening Hyper-V or Docker Desktop.
These reboot and elevated lifecycle steps are separate from offline regression
coverage; do not infer their success from mocked tests.

To migrate to a custom domain or another server, change only the ignored
deployment environment origins and infrastructure configuration. Keep frontend
API values relative and do not add a public hostname to tracked source,
Dockerfiles or documentation.

# DevCraft single-server deployment

This directory deploys the frontend, Central Auth, and Debug Arena behind one
localhost-only gateway. It uses the existing cloud MongoDB databases only; no
MongoDB or Redis container is created.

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
- `auth-tls-key.pem`, `auth-tls-cert.pem`, and `auth-ca.pem` — internal Auth TLS material; the certificate must contain `auth`.
- `evaluator-worker-shared-secret.txt` — random 32+ character secret shared only by Arena and the worker.

Set `EVALUATOR_RUNTIME_DIGEST` to the immutable digest of the evaluator image
loaded into the dedicated rootless engine. The Arena URL must be the private
worker `/evaluate` endpoint. Use HTTPS for staging/production; local HTTP is
allowed only for loopback development testing.

## Build and validate without starting applications

```powershell
docker compose config --quiet
docker compose build gateway auth arena
docker build -f ../../devcraft-debug-arena-backend/Dockerfile.evaluator `
  -t devcraft-arena-evaluator:local ../../devcraft-debug-arena-backend
docker build -f ../../devcraft-debug-arena-backend/Dockerfile.evaluator-worker `
  -t devcraft-arena-evaluator-worker:local ../../devcraft-debug-arena-backend
```

Load the evaluator image into the dedicated rootless engine, inspect its
immutable digest, and use that digest in `EVALUATOR_RUNTIME_DIGEST`. Do not
publish the worker or evaluator ports.

## Safe local smoke test

After the dedicated worker is running privately and its TLS/secret settings
match `env/arena.env`, start the complete local stack:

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

The approximate local budget is 256 MB gateway, 384 MB Auth, 512 MB Arena,
plus the worker and evaluator limits. Each evaluator remains capped at 128 MB,
0.5 CPU, 32 PIDs, and 3 seconds. Mentor CVs persist in `auth_uploads`.

Rollback with `docker compose down`, restore the previous Compose revision and
image tags, then `docker compose up -d`; never remove `auth_uploads`.

For a Linux VPS, copy the Compose directory, immutable images, secrets, and
an encrypted uploads backup. Configure the cloud MongoDB allowlist, private
worker network/TLS, stable public gateway HTTPS hostname, and unchanged JWT
issuer/signing key. Validate on an alternate port before switching traffic.
Do not enable Tailscale Funnel until the worker boundary, TLS, backups,
monitoring, and rollback have been reviewed.

#!/usr/bin/env bash
# Run on the dedicated Ubuntu VM as the existing rootless Docker service user.
# stdout is a nonsecret receipt. No VM, runtime or container settings are changed.
set -euo pipefail
worker=${1:?running worker container name required}
image=${2:?approved worker GHCR digest reference required}
revision=${3:?approved worker commit SHA required}
runtime=${4:?certified runtime Docker image ID required}
[[ $image =~ ^ghcr\.io/team-dod-devcraft/devcraft-debug-arena-backend/worker@sha256:[0-9a-f]{64}$ ]]
[[ $revision =~ ^[0-9a-f]{40}$ && $runtime =~ ^sha256:[0-9a-f]{64}$ ]]
unset DOCKER_CONTEXT
export DOCKER_HOST="unix:///run/user/$(id -u)/docker.sock"
[[ $(id -u) != 0 ]]
docker info --format '{{json .SecurityOptions}}' | grep -q 'name=rootless'
[[ $(docker info --format '{{.CgroupDriver}}:{{.CgroupVersion}}') == systemd:2 ]]
[[ $(docker inspect --format '{{.State.Running}}' "$worker") == true ]]
[[ $(docker inspect --format '{{.Image}}' "$worker") == "$(docker image inspect --format '{{.Id}}' "$image")" ]]
[[ $(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$image") == "$revision" ]]
[[ $(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.source"}}' "$image") == https://github.com/Team-DoD-Devcraft/devcraft-debug-arena-backend ]]
[[ $(docker exec "$worker" printenv EVALUATOR_RUNTIME_DIGEST) == "$runtime" ]]
runtime_ref=$(docker exec "$worker" printenv EVALUATOR_IMAGE)
[[ $(docker image inspect --format '{{.Id}}' "$runtime_ref") == "$runtime" ]]
printf '{"workerImage":"%s","workerSha":"%s","runtimeImageId":"%s"}\n' "$image" "$revision" "$runtime"

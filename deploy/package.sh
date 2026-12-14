#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
stage=$(mktemp -d)
out="$PWD/release/ResumeArk-ECS"
mkdir -p "$stage/bin" "$out"
if test -z "${ARK_RUNTIME:-}"; then
  npm pack --ignore-scripts --pack-destination "$stage" node-linux-x64@24.22.3
  tar xzf "$stage/node-linux-x64-24.22.3.tgz" -C "$stage" package/bin/node package/LICENSE
  ARK_RUNTIME="$stage/package"
fi
cp "$ARK_RUNTIME/bin/node" "$stage/bin/"
cp "$ARK_RUNTIME/LICENSE" "$stage/bin/"
tar czf "$out/resume-ark.tgz" web src/model.ts src/design.ts backend/server.mjs backend/provision.mjs backend/schema.sql backend/package*.json backend/node_modules -C "$stage" bin -C "$PWD/deploy" nginx_site.py install.sh
cp deploy/deploy.command deploy/部署说明.md "$out/"
(cd "$out" && sha256sum resume-ark.tgz > SHA256SUMS)
cd release
zip -0q ResumeArk-ECS.zip ResumeArk-ECS/deploy.command ResumeArk-ECS/部署说明.md ResumeArk-ECS/SHA256SUMS ResumeArk-ECS/resume-ark.tgz

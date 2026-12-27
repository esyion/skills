#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../../.." && pwd)"
SKILL_SRC="${REPO_ROOT}/skills/mica-gzh"
DIST_DIR="${REPO_ROOT}/dist"

VERSION="$(python3 -c "import json; print(json.load(open('${SCRIPT_DIR}/connector-meta.json'))['version'])")"
STAGE_DIR="$(mktemp -d)"
trap 'rm -rf "${STAGE_DIR}"' EXIT

PKG_NAME="mica"
PKG_DIR="${STAGE_DIR}/${PKG_NAME}"
mkdir -p "${PKG_DIR}/skills/mica-gzh" "${DIST_DIR}"

cp "${SCRIPT_DIR}/connector-meta.json" "${PKG_DIR}/"
cp "${SCRIPT_DIR}/mcp.json" "${PKG_DIR}/"
cp "${SCRIPT_DIR}/token-schema.json" "${PKG_DIR}/"
cp "${SCRIPT_DIR}/icon.svg" "${PKG_DIR}/"
cp -R "${SKILL_SRC}/." "${PKG_DIR}/skills/mica-gzh/"

# Clean transient files
find "${PKG_DIR}" \( -name ".DS_Store" -o -name "__pycache__" -o -name "*.pyc" \) -exec rm -rf {} +

OUT_ZIP="${DIST_DIR}/mica-workbuddy-connector-v${VERSION}.zip"
rm -f "${OUT_ZIP}"

(
  cd "${STAGE_DIR}"
  zip -r "${OUT_ZIP}" "${PKG_NAME}" >/dev/null
)

echo "Built: ${OUT_ZIP}"
unzip -l "${OUT_ZIP}"

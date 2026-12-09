#!/usr/bin/env bash
# Upload the site to IONOS web hosting (or any host with SSH and rsync).
#
#   tools/deploy.sh             upload new and changed files
#   tools/deploy.sh --dry-run   only list what would be uploaded
#   tools/deploy.sh --prune     also remove files from the server that the site no longer has
#
# The target comes from tools/deploy.env (not committed; copy tools/deploy.env.example).
# No password is stored anywhere: SSH asks for it, or uses your SSH key.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ ! -f tools/deploy.env ]]; then
  echo "Missing tools/deploy.env: copy tools/deploy.env.example and fill it in." >&2
  exit 1
fi
# shellcheck source=/dev/null
source tools/deploy.env
: "${DEPLOY_HOST:?Set DEPLOY_HOST in tools/deploy.env}"
: "${DEPLOY_USER:?Set DEPLOY_USER in tools/deploy.env}"
: "${DEPLOY_PATH:?Set DEPLOY_PATH in tools/deploy.env}"

# The site gets a folder of its own inside the webspace. Never upload into the webspace root, where
# the old site lives: only a plain relative folder name is accepted (no /, ~ or .. at the start).
target="${DEPLOY_PATH%/}"
case "$target" in
  "" | . | ./* | /* | "~"* | ..* | */..* )
    echo "DEPLOY_PATH must be a dedicated folder inside the webspace, for example zefwih-site" >&2
    exit 1 ;;
esac

args=(-rltvz --exclude-from=tools/deploy-exclude.txt)
for a in "$@"; do
  case "$a" in
    --dry-run) args+=(--dry-run) ;;
    --prune) args+=(--delete) ;;
    *) echo "Unknown option: $a" >&2; exit 1 ;;
  esac
done

if [[ -n "$(git status --porcelain 2>/dev/null)" ]]; then
  echo "Note: there are uncommitted changes; they are uploaded too."
fi

python3 tools/build.py
rsync "${args[@]}" -e "ssh ${DEPLOY_SSH_OPTS:-}" ./ "${DEPLOY_USER}@${DEPLOY_HOST}:${target}/"
echo "Done: ${DEPLOY_HOST}:${target}/"

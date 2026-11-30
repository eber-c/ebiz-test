#!/usr/bin/env bash
# Production guard (deploy-production.yml): HEAD must be a merge commit whose second parent is
# the tip of exactly one origin release/* branch, and the merged tree must equal that tip, so
# production receives exactly what QA tested. Same script as the SAPS-4HANA repository.
#
# Needs: a checkout with at least HEAD and its parents' ids (fetch-depth: 2) and an `origin`
# remote. Writes `branch=<release branch>` to $GITHUB_OUTPUT when set; prints it otherwise.
# Exit 1 with an ::error:: annotation on any failure.
set -euo pipefail

out="${GITHUB_OUTPUT:-/dev/stdout}"

if ! git rev-parse -q --verify 'HEAD^2' >/dev/null; then
  echo "::error::HEAD is not a merge commit. main only accepts a release/* branch merged with 'Create a merge commit'."
  exit 1
fi

second=$(git rev-parse 'HEAD^2')
branches=$(git ls-remote --heads origin 'release/*' \
  | awk -v sha="$second" '$1 == sha { sub("refs/heads/", "", $2); print $2 }')
count=$(printf '%s\n' "$branches" | grep -c . || true)
if [ "$count" -ne 1 ]; then
  echo "::error::The merged commit $second is not the tip of exactly one release/* branch (found: ${branches:-none})."
  exit 1
fi

if ! git cat-file -e "$second^{commit}" 2>/dev/null; then
  git fetch --no-tags --depth=1 origin "$second"
fi
if ! git diff --quiet "$second" HEAD; then
  echo "::error::main differs from $branches after the merge, so main contains changes QA did not test. Merge main into the release branch by PR, let QA retest, then merge again."
  git diff --stat "$second" HEAD
  exit 1
fi

echo "branch=$branches" >> "$out"
echo "Release merge OK: $branches @ $second, tree identical to main" >&2

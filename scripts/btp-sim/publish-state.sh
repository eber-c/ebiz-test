#!/usr/bin/env bash
# Records a simulated deployment on the `btp-sim` branch, which plays the role of the BTP
# cockpit: state.json holds what runs in each subaccount / space, README.md renders it as a
# table (open the branch on GitHub to see it). Called by deploy-reusable.yml.
#
#   bash scripts/btp-sim/publish-state.sh <deployment-record.json>
#
# Deploys to different environments can finish at the same time, so the push is retried on a
# fresh copy of the branch. The branch has no history with the code and no ruleset.
set -euo pipefail

record="$1"
branch=btp-sim
dir="${RUNNER_TEMP:-/tmp}/btp-sim-state"
cli="node scripts/btp-sim/cli.js"

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

for attempt in 1 2 3 4 5; do
  git worktree remove --force "$dir" 2>/dev/null || rm -rf "$dir"
  git worktree prune
  if git fetch --quiet --depth 1 origin "+refs/heads/$branch:refs/remotes/origin/$branch" 2>/dev/null; then
    git worktree add --quiet --detach "$dir" "origin/$branch"
  else
    echo "Branch $branch does not exist yet: creating it."
    git worktree add --quiet --detach "$dir" HEAD
    git -C "$dir" checkout --quiet --orphan "$branch-new"
    git -C "$dir" rm -rfq .
  fi

  $cli record "$record" --state "$dir/state.json"
  $cli status --state "$dir/state.json" --markdown > "$dir/README.md"
  summary=$(node -p "const r=require(process.argv[1]); r.subaccount+'/'+r.space+': '+r.mtaId+' '+r.version+' from '+r.branch+' @ '+r.commit.slice(0,7)" "$(cd "$(dirname "$record")" && pwd)/$(basename "$record")")

  git -C "$dir" add state.json README.md
  git -C "$dir" commit --quiet -m "btp-sim: $summary"
  if git -C "$dir" push --quiet origin "HEAD:refs/heads/$branch"; then
    echo "Recorded on branch $branch: $summary"
    if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then cat "$dir/README.md" >> "$GITHUB_STEP_SUMMARY"; fi
    exit 0
  fi
  echo "Push to $branch was rejected (another deploy recorded first); retrying ($attempt/5)."
  sleep $((attempt * 3))
done

echo "::error::Could not record the deployment on branch $branch."
exit 1

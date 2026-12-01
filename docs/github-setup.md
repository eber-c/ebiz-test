# GitHub setup for the demo

Done once by a repository admin, in this order. BTP is simulated (`scripts/btp-sim`), so the
environments hold **variables** naming the subaccount and space instead of Cloud Foundry
secrets. The values must exist in [btp-sim/landscape.json](../btp-sim/landscape.json), or the
simulated `cf target` fails.

## 1. First push and branches

```sh
git add -A
git commit -m "chore: [S4-900] demo app and release flow"
git push -u origin main

# dev and the first release start from the same commit
git switch -c dev && git push -u origin dev
git switch -c release/1.0.0.0 main && git push -u origin release/1.0.0.0
git switch dev
```

The first push to `main` runs **Deploy PROD**, and its guard fails, because that push is not a
release merge. That failure is expected.

## 2. Settings › General

- Default branch: **`dev`**.
- Pull Requests: allow **squash merging** (default message: *Pull request title*) and **merge
  commits**; disallow rebase merging. Enable *Automatically delete head branches*.

## 3. Settings › Environments

| GitHub environment | Deployment branches | Variable `BTP_SUBACCOUNT` | Variable `CF_SPACE` | Protection |
| :--- | :--- | :--- | :--- | :--- |
| `dev` | `dev` | `EbizS4HDev` | `ebiz-dev` | — |
| `dev-next` | `dev-next` | `EbizS4HDev` | `ebiz-dev-next` | — |
| `qa` | `release/*` | `EbizS4HQa` | `ebiz-qa` | — |
| `qa-next` | `release/*` | `EbizS4HQa` | `ebiz-qa-next` | — |
| `production` | `main` | `EbizS4HProd` | `ebiz-prod` | Required reviewers: the Release Approver; *Prevent self-review* |

The space names are the simulated ones. In the real setup the environments also hold the
`CF_*` secrets for that subaccount and space.

The deploy jobs push the simulated landscape to the **`btp-sim`** branch; the first deploy
creates it. Keep it out of every ruleset, don't make it the default branch, and don't merge it
anywhere: it has no history in common with the code. The deploy jobs request
`contents: write` themselves, so the default workflow permission can stay read-only.

## 4. Settings › Secrets and variables › Actions › Variables (repository)

- `QA_RELEASE_BRANCH` = `release/1.0.0.0`
- `QA_NEXT_RELEASE_BRANCH`: don't create it yet. The Release Manager sets it when the
  next-release track opens and deletes it at the switch (GitHub variables can't be empty).

## 5. Labels and milestones

```sh
gh label create verified-in-dev --color 2A9D8F --description "Checked in DEV by the Dev"
gh label create promoted-to-qa  --color E9A23B --description "Cherry-picked into the release in QA"
gh api repos/{owner}/{repo}/milestones -f title=1.0.0.0
gh api repos/{owner}/{repo}/milestones -f title=1.1.0.0
```

## 6. Settings › Rules › Rulesets

Required status checks are **`Tests`** and **`PR title`**. Run one PR first so GitHub knows them.

| Target | Rules |
| :--- | :--- |
| `dev` | PR, 1 approval, required checks, merge method **squash** only, block force pushes and deletion |
| `dev-next` | PR, 1 approval, required checks, merge methods **squash** and **merge commit** (merge commits are for the Release Manager's sync PRs from `dev`), block force pushes and deletion |
| `release/*` | PR, 1 approval, required checks, merge method **merge commit** only, block force pushes and deletion |
| `main` | PR, 1 approval, required checks, merge method **merge commit** only, block force pushes and deletion, no bypass |
| tags `v*` | block updates and deletion |

For the demo, one person can play every role. Then turn off "Require approvals", or add a
second GitHub account as reviewer, because nobody can approve their own PR.

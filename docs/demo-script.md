# Demo script

For the live walkthrough of one change from `dev` to production, use
[demo-guide.pdf](demo-guide.pdf) (GitHub Desktop). This script has two scenarios: a regular
change that goes all the way to production, and next-release work done in parallel.

BTP is not available, so every deploy goes to a **simulated BTP** (`scripts/btp-sim`). The Deploy
run checks the target subaccount and space, compiles the app, starts it with S/4 mocked and
calls `/customers/Customers`. It then records the deployment on the **`btp-sim` branch**.
Keep that branch open in a browser tab during the session: its README is the "BTP cockpit". It shows
which version, GitHub branch and commit run in every subaccount and space. From a terminal:

```sh
npm run btp:status -- --remote     # the landscape as GitHub Actions left it
npm run btp:deploy -- dev          # optional: a local simulated deploy, to show what a deploy does
```

The repository's **Deployments** page also lists each GitHub environment's last commit.

Before the session, do the setup in [github-setup.md](github-setup.md). The roles are in brackets.
One person can play them all if approvals are turned off; see the end of the setup.

`<n>` is the PR number that `gh pr create` prints.

---

## Scenario 1 — regular flow (release 1.0.0.0, ticket S4-101)

**1. Branch from `dev`** (Dev)

```sh
git switch dev
git pull
git switch -c feature/customer-created-on
```

**2. Make a small change** (Dev). In `srv/annotations.cds`, add a column to `UI.LineItem`:

```cds
    { Value: CreatedOn,    Label: 'Created on' },
```

Show it locally with `npx cds watch`: open http://localhost:4004 › *Customers* › *Fiori preview*.
S/4 is mocked from `srv/external/data`. Then commit; commits inside the branch are free:

```sh
npm test
git commit -am "WIP: created on column"
git push -u origin feature/customer-created-on
```

**3. Open the PR into `dev`** (Dev). Optionally, show the `PR title` check failing first with a
title like `created on column`, then fix the title.

```sh
gh pr create --base dev --milestone 1.0.0.0 \
  --title "feat(customers): [S4-101] show the creation date in the customer list" \
  --body "Jira: S4-101. Adds a Created on column."
```

Jira: the ticket goes to **PEER REVIEW**.

**4. Approve and squash-merge** (Reviewer)

```sh
gh pr review <n> --approve
gh pr merge <n> --squash --delete-branch
```

**Deploy DEV** runs. Its summary shows branch `dev`, environment `dev`, subaccount **EbizS4HDev**
and space **ebiz-dev**. Refresh the `btp-sim` branch: **EbizS4HDev / ebiz-dev** now shows the
squash commit. Its subscriber, **EbizS4HDevSubscribe**, gets the change.

**5. Check it in DEV and label the PR** (Dev)

```sh
gh pr edit <n> --add-label verified-in-dev
```

**6. Cherry-pick into `release/1.0.0.0`** (Release Manager). This is the queue:

```sh
gh pr list --state merged --base dev --search "label:verified-in-dev -label:promoted-to-qa milestone:1.0.0.0"
```

Then the recipe:

```sh
git fetch origin
git switch -c chore/promote-to-qa-b01 origin/release/1.0.0.0
git log --reverse --format="%h %s" origin/dev --grep "S4-101"
git cherry-pick -x <sha>
git push -u origin chore/promote-to-qa-b01
gh pr create --base release/1.0.0.0 \
  --title "chore(release): [S4-900] promote S4-101 to QA" \
  --body "S4-101 from PR #<n> (commit <sha>)."
gh pr merge <promotion-pr> --merge --delete-branch
gh pr edit <n> --add-label promoted-to-qa
```

**Deploy QA** runs for subaccount **EbizS4HQa**, space **ebiz-qa**. On the `btp-sim` branch,
**EbizS4HQa / ebiz-qa** shows `release/1.0.0.0`. Jira: DEV COMPLETE; then UI/UX and QA test in QA.

> To show the simultaneous release, run Scenario 2 now, while 1.0.0.0 is "in QA", and come back
> to step 7 afterwards.

**7. Merge `release/1.0.0.0` into `main`** (Release Manager opens the PR, Release Approver merges)

```sh
gh pr create --base main --head release/1.0.0.0 \
  --title "chore(release): [S4-900] release 1.0.0.0" \
  --body "Tickets: S4-101. QA sign-off: <link>."
gh pr merge <release-pr> --merge
```

**Deploy PROD** runs:
- the guard checks the merge;
- the deploy waits on *Review deployments* until the Release Approver approves the `production`
  environment;
- the deploy goes to **EbizS4HProd**, and **EbizS4HProd / ebiz-prod** shows the merge commit on
  the `btp-sim` branch;
- the tag `v1.0.0.0` is created.

---

## Scenario 2 — simultaneous release (release 1.1.0.0, ticket S4-201)

Run this while 1.0.0.0 is in QA, between steps 6 and 7 of Scenario 1. The rules are in
[next-release-track.md](next-release-track.md).

**1. Open the next-release track** (Release Manager)

```sh
git fetch origin
git push origin origin/dev:refs/heads/dev-next                         # Deploy DEV-next runs
git push origin origin/release/1.0.0.0:refs/heads/release/1.1.0.0

git switch -c chore/version-1.1.0 origin/release/1.1.0.0
npm version 1.1.0 --no-git-tag-version                                 # package.json
# set "version: 1.1.0" in mta.yaml
git commit -am "chore: version 1.1.0"
git push -u origin chore/version-1.1.0
gh pr create --base release/1.1.0.0 --title "chore(release): [S4-900] version 1.1.0" --body "Opens release 1.1.0.0."
gh pr merge <version-pr> --merge --delete-branch

gh variable set QA_NEXT_RELEASE_BRANCH --body release/1.1.0.0
gh workflow run "Deploy QA-next" --ref release/1.1.0.0
```

**2. Branch from `dev-next`** (Dev), not from `dev`.

```sh
git fetch origin
git switch -c feature/customer-filters origin/dev-next
```

**3. Make the change and open the PR** (Dev). Add filters at the end of `srv/annotations.cds`:

```cds
annotate CustomerService.Customers with @(
  UI.SelectionFields: [ Name, AccountGroup ]
);
```

```sh
npm test
git commit -am "customer filters"
git push -u origin feature/customer-filters
gh pr create --base dev-next --milestone 1.1.0.0 \
  --title "feat(customers): [S4-201] filter customers by name and account group" \
  --body "Jira: S4-201 (release 1.1.0.0)."
```

**4. Approve and squash-merge into `dev-next`** (Reviewer)

```sh
gh pr review <n> --approve
gh pr merge <n> --squash --delete-branch
```

**Deploy DEV-next** runs: same subaccount **EbizS4HDev**, but the extra space **ebiz-dev-next**.
Point out that **Deploy DEV** did not run: the DEV default space still runs exactly the 1.0.0.0
code. The `btp-sim` branch shows it side by side: **ebiz-dev** keeps the `dev` commit, and
**ebiz-dev-next** gets the `dev-next` commit. The Dev checks the change and adds `verified-in-dev`.

**5. Cherry-pick into `release/1.1.0.0`** (Release Manager). Same recipe, with milestone
`1.1.0.0`, from `origin/dev-next`:

```sh
git fetch origin
git switch -c chore/promote-next-b01 origin/release/1.1.0.0
git log --reverse --format="%h %s" origin/dev-next --grep "S4-201"
git cherry-pick -x <sha>
git push -u origin chore/promote-next-b01
gh pr create --base release/1.1.0.0 --title "chore(release): [S4-900] promote S4-201 to QA-next" --body "S4-201 from PR #<n>."
gh pr merge <promotion-pr> --merge --delete-branch
```

**Deploy QA-next** runs for **EbizS4HQa**, space **ebiz-qa-next**. The `btp-sim` branch now
shows both releases in QA: 1.0.0.0 in **ebiz-qa** and 1.1.0.0 in **ebiz-qa-next**.
**No merge to `main` yet**: if
`release/1.1.0.0` reached `main` now, the production guard would refuse it, because it is not
`QA_RELEASE_BRANCH`.

**Optional: keep the next track current.** When a 1.0.0.0 change lands in `dev` (or in
`release/1.0.0.0`), the Release Manager carries it forward with a merge-commit PR:

```sh
gh pr create --base dev-next --head dev --title "chore(release): [S4-900] sync dev into dev-next" --body "Forward sync."
gh pr merge <sync-pr> --merge
gh pr create --base release/1.1.0.0 --head release/1.0.0.0 --title "chore(release): [S4-900] sync 1.0.0.0 into 1.1.0.0" --body "Forward sync."
gh pr merge <sync-pr> --merge
```

Now go back to Scenario 1, step 7, and ship 1.0.0.0.

---

## The switch — 1.1.0.0 becomes the current release (Release Manager)

After `v1.0.0.0` is tagged:

```sh
# 1. QA's default space now belongs to 1.1.0.0; the next track closes
gh variable set QA_RELEASE_BRANCH --body release/1.1.0.0
gh variable delete QA_NEXT_RELEASE_BRANCH

# 2. bring the 1.0.0.0 release merge into 1.1.0.0 (Deploy QA runs, default space)
gh pr create --base release/1.1.0.0 --head main --title "chore(release): [S4-900] bring release 1.0.0.0 into 1.1.0.0" --body "Switch."
gh pr merge <switch-pr> --merge

# 3. next-release work into dev: an admin allows merge commits on dev for this PR only
gh pr create --base dev --head dev-next --title "chore(release): [S4-900] merge next-release work into dev" --body "Switch."
gh pr merge <dev-pr> --merge
# admin: set dev back to squash only; dev-next is retired
```

Then 1.1.0.0 follows Scenario 1, step 7:

```sh
gh pr create --base main --head release/1.1.0.0 --title "chore(release): [S4-900] release 1.1.0.0" --body "Tickets: S4-201."
gh pr merge <release-pr> --merge
```

The guard passes, because `release/1.1.0.0` is now the current release and already contains
`main`. After the approval it deploys to **EbizS4HProd** and tags `v1.1.0.0`.

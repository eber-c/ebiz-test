# Next-release track (temporary)

Use it only when Devs have spare time while the current release is in QA and the PO wants to start
the next one. It is optional, and it does not change the current release's flow: `dev` and
`release/1.0.0.0` stay exactly as they are.

## Why a separate track

If next-release work were merged into `dev`, DEV would run code that is not part of the release
in QA. A fix for 1.0.0.0 would then be checked in DEV on top of 1.1.0.0 code: it could pass only
because of that code, or fail because of it. So next-release work gets its own integration branch
and its own CF spaces.

## The two tracks side by side

| | Current release (e.g. 1.0.0.0) | Next release (e.g. 1.1.0.0) |
| :--- | :--- | :--- |
| Devs branch from / PR into | `dev` | `dev-next` |
| DEV | **EbizS4HDev**, default space · GitHub env `dev` | **EbizS4HDev**, extra space · GitHub env `dev-next` |
| Release branch | `release/1.0.0.0` (variable `QA_RELEASE_BRANCH`) | `release/1.1.0.0` (variable `QA_NEXT_RELEASE_BRANCH`) |
| QA | **EbizS4HQa**, default space · GitHub env `qa` | **EbizS4HQa**, extra space · GitHub env `qa-next` |
| PROD | `main` → GitHub env `production` | not before the switch (the production guard refuses it) |
| PR milestone | `1.0.0.0` | `1.1.0.0` |

GitHub names are in code font; BTP names are in bold.

## Rules

1. **Changes flow forward only**: `dev` → `dev-next` and `release/1.0.0.0` → `release/1.1.0.0`,
   never back. The current release never receives next-release code.
2. **Next-release Devs** branch from `dev-next`, open the PR into `dev-next` (squash), and
   check their change in the DEV extra space. Same steps, same title format, same
   `verified-in-dev` label.
3. **The Release Manager** promotes from `dev-next` into `release/1.1.0.0` with the same
   cherry-pick recipe. The PR's milestone says which track it belongs to.
4. **Keep the next track current.** After something lands in `dev`, the Release Manager merges
   `dev` into `dev-next` by PR (*Create a merge commit*). After something lands in
   `release/1.0.0.0`, the Release Manager merges it into `release/1.1.0.0` the same way. Do it
   after each promotion, or at least daily. A conflict is resolved on the next-release side, by
   the Dev who owns the conflicting change.

## Opening the track (Release Manager)

1. Create `dev-next` from `dev`, and `release/1.1.0.0` from `release/1.0.0.0`. The next release
   has to contain the current one, and in the first release `main` does not have the app yet.
2. Bump the version to `1.1.0` on `release/1.1.0.0` by PR (`mta.yaml` and `package.json`).
3. Set the repository variable `QA_NEXT_RELEASE_BRANCH` = `release/1.1.0.0`.
4. Create milestone `1.1.0.0` and tell the Devs which tickets go to the next track.

## The switch, after the current release ships (Release Manager)

Once `v1.0.0.0` is tagged:

1. Set `QA_RELEASE_BRANCH` = `release/1.1.0.0` and delete the variable `QA_NEXT_RELEASE_BRANCH`.
2. Open a PR `main` → `release/1.1.0.0`, and merge it with *Create a merge commit*. It brings the
   release merge into 1.1.0.0, so `release/1.1.0.0` can later be merged into `main` unchanged. The
   push deploys 1.1.0.0 to the **default** QA space.
3. Open a PR `dev-next` → `dev`, and merge it with *Create a merge commit*. A repository admin
   allows merge commits on `dev` for this PR only, then removes the permission again. A merge
   commit keeps each ticket's own commit, so `git log --grep` and cherry-picks keep working. DEV's
   default space now runs the next-release code.
4. Retire the track: no more PRs into `dev-next`, and the extra spaces can be stopped. The next
   time, create a fresh `dev-next` from `dev`.

From here, 1.1.0.0 is the current release and follows the normal flow up to `main`.

## Real BTP notes (SAPS-4HANA)

- An extra space in the same subaccount runs a second copy of the multitenant app. The SAPS-4HANA
  `mta.yaml` already derives `xsappname`, the SaaS registry `appName` and the route from
  `${space}`, so the copies don't collide. Override the `displayName` in the next-track
  `.mtaext` so subscribers can tell the two apps apart.
- Create the Credential Store by hand in the extra space too, before the first deploy.
- A test subscriber subaccount has to subscribe to the next-track app (in the subscriber
  subaccount: Subscriptions › the app with the next-track display name).
- The extra spaces count against the subaccount's quotas (memory, HDI containers).
- Separate spaces are separate MTA deployments, so the 1.1.0 version in the extra QA space does
  not block a later 1.0.0.1 hotfix in the default QA space.

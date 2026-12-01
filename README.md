# ebiz-test — release flow demo

A small SAP CAP service that lists customers from S/4HANA. It is used to show developers the
DEV → QA → PROD release flow of the SAPS-4HANA project: branches, PRs, cherry-picks, releases, and
next-release work done in parallel.

- **Nothing is stored.** Every read of `Customers` is delegated to the S/4HANA Business Partner
  API (`API_BUSINESS_PARTNER`).
- **S/4 is mocked** locally, in tests and in CI, from `srv/external/data`. In production the app
  would use the subscriber's `EBIZ_S4HANA` destination.
- **BTP is simulated** (`scripts/btp-sim`), because BTP is not available. A deploy runs the
  checks a real `cf deploy` would make, starts the app and calls it. It then records the
  deployment on the **`btp-sim` branch**, whose README shows what runs in each BTP subaccount
  and CF space. See [The simulated BTP](#the-simulated-btp).

## Run it

```sh
npm install
npm test
npx cds watch        # http://localhost:4004 › Customers › Fiori preview
```

## The simulated BTP

The landscape is [btp-sim/landscape.json](btp-sim/landscape.json): the global account
**Integra Capital Group**, with the provider subaccounts **EbizS4HDev**, **EbizS4HQa** and
**EbizS4HProd**, their CF spaces and their subscribers. Every Deploy workflow calls
`scripts/btp-sim/cli.js deploy`, which does what `cf deploy` would do, in order:

1. **cf target**: `BTP_SUBACCOUNT` and `CF_SPACE` (GitHub environment variables) must name a
   subaccount and space that exist in the landscape. A typo fails the deploy.
2. **mbt build**: `mta.yaml` and `package.json` carry the same version, the stage `.mtaext`
   extends `ebiz-test` with its own ID, and the CDS model compiles.
3. **start**: the app starts (S/4 mocked) and must answer `GET /customers/Customers`.
4. **record**: version, GitHub branch, commit and time go to `state.json` on the `btp-sim`
   branch, and the branch README shows the whole landscape.

Nothing reaches BTP, Cloud Foundry or S/4. The job log still lists the real commands.

```sh
npm run btp:status -- --remote     # what GitHub Actions deployed (reads origin/btp-sim)
npm run btp:deploy -- dev          # local simulated deploy: dev, dev-next, qa, qa-next or production
npm run btp:status                 # the local landscape (.btp-sim/state.json, not committed)
```

## The flow

| GitHub branch | GitHub environment | BTP subaccount / CF space (simulated) | Who merges |
| :--- | :--- | :--- | :--- |
| `feature/…` from `dev` | — | your computer | the Dev's own commits |
| `dev` | `dev` | **EbizS4HDev** / ebiz-dev | Reviewer, squash |
| `release/A.B.C.D` (`QA_RELEASE_BRANCH`) | `qa` | **EbizS4HQa** / ebiz-qa | Release Manager, cherry-pick PR, merge commit |
| `main` | `production` (approval) | **EbizS4HProd** / ebiz-prod | Release Approver, merge commit; tag `vA.B.C.D` |

**Next-release track** (temporary, while the current release is in QA):

| GitHub branch | GitHub environment | BTP subaccount / CF space (simulated) |
| :--- | :--- | :--- |
| `dev-next` | `dev-next` | **EbizS4HDev** / ebiz-dev-next |
| `release/A.B.C.D` (`QA_NEXT_RELEASE_BRANCH`) | `qa-next` | **EbizS4HQa** / ebiz-qa-next |

- [docs/demo-guide.pdf](docs/demo-guide.pdf): the live demo, one change from `dev` to production,
  with GitHub Desktop and the browser (source: `docs/demo-guide.html`).
- [docs/demo-script.md](docs/demo-script.md): both scenarios, including next-release work in
  parallel.
- [docs/next-release-track.md](docs/next-release-track.md): the rules for parallel next-release
  work, and the switch once the current release ships.
- [docs/github-setup.md](docs/github-setup.md): environments, variables, rulesets and labels.

PR titles follow `type(area): [S4-123] description` (the `PR title` check). Commits inside a
branch are free.

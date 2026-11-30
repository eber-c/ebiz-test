# ebiz-test — release flow demo

A small SAP CAP service that lists customers from S/4HANA. It is used to show developers the
DEV → QA → PROD release flow of the SAPS-4HANA project: branches, PRs, cherry-picks, releases, and
next-release work done in parallel.

- **Nothing is stored.** Every read of `Customers` is delegated to the S/4HANA Business Partner
  API (`API_BUSINESS_PARTNER`).
- **S/4 is mocked** locally, in tests and in CI, from `srv/external/data`. In production the app
  would use the subscriber's `EBIZ_S4HANA` destination.
- **BTP is mocked.** The deploy workflows run the tests, then print the Cloud Foundry commands
  they would run and record a GitHub deployment per environment.

## Run it

```sh
npm install
npm test
npx cds watch        # http://localhost:4004 › Customers › Fiori preview
```

## The flow

| GitHub branch | GitHub environment | BTP subaccount / CF space (mocked) | Who merges |
| :--- | :--- | :--- | :--- |
| `feature/…` from `dev` | — | your computer | the Dev's own commits |
| `dev` | `dev` | **EbizS4HDev** / ebiz-dev | Reviewer, squash |
| `release/A.B.C.D` (`QA_RELEASE_BRANCH`) | `qa` | **EbizS4HQa** / ebiz-qa | Release Manager, cherry-pick PR, merge commit |
| `main` | `production` (approval) | **EbizS4HProd** / ebiz-prod | Release Approver, merge commit; tag `vA.B.C.D` |

**Next-release track** (temporary, while the current release is in QA):

| GitHub branch | GitHub environment | BTP subaccount / CF space (mocked) |
| :--- | :--- | :--- |
| `dev-next` | `dev-next` | **EbizS4HDev** / ebiz-dev-next |
| `release/A.B.C.D` (`QA_NEXT_RELEASE_BRANCH`) | `qa-next` | **EbizS4HQa** / ebiz-qa-next |

- [docs/demo-script.md](docs/demo-script.md): the two demo scenarios, step by step.
- [docs/next-release-track.md](docs/next-release-track.md): the rules for parallel next-release
  work, and the switch once the current release ships.
- [docs/github-setup.md](docs/github-setup.md): environments, variables, rulesets and labels.

PR titles follow `type(area): [S4-123] description` (the `PR title` check). Commits inside a
branch are free.

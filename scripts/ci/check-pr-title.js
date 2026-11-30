'use strict';

/**
 * PR title check (required status check `PR title`, workflow .github/workflows/pr-title.yml).
 * Same rule as the SAPS-4HANA repository.
 *
 * The PR title becomes the squash commit message in `dev` (or `dev-next`), and the Release
 * Manager finds a ticket's commits by its Jira key (`git log --grep "S4-123"`). So every PR
 * title must be
 *
 *   type(area): [S4-123] short description
 *   type(area): [S4-123, S4-127] short description      several tickets
 *   type: [S4-123] short description                    area is optional
 *
 * with type one of feat, fix, refactor, docs, test, chore. A title produced by GitHub's
 * Revert button (`Revert "..."`) is also accepted. Commits inside a branch are free (WIP is fine).
 *
 *   node scripts/ci/check-pr-title.js "<title>"     exit 0 = valid, 1 = invalid
 */

const TYPES = ['feat', 'fix', 'refactor', 'docs', 'test', 'chore'];

// type, optional lower-case (area), ": [S4-123]" or ": [S4-123, S4-127]", then a description.
// Keep TYPES above in sync with the alternation here.
const TITLE = /^(feat|fix|refactor|docs|test|chore)(\([a-z0-9][a-z0-9 ,/._-]*\))?: \[S4-\d+(, ?S4-\d+)*\] \S.*$/;
const REVERT = /^Revert ".+"$/;

function isValidTitle(title) {
  const t = String(title || '').trim();
  return TITLE.test(t) || REVERT.test(t);
}

const EXAMPLE = 'feat(customers): [S4-101] show the creation date in the customer list';

if (require.main === module) {
  const title = process.argv[2] ?? '';
  if (isValidTitle(title)) {
    console.log(`PR title OK: ${title}`);
  } else {
    console.error(
      `PR title does not follow the convention:\n  ${title}\n\n` +
      `Expected: type(area): [S4-123] description   (types: ${TYPES.join(', ')})\n` +
      `Example:  ${EXAMPLE}\n` +
      'Edit the PR title; the check reruns automatically.'
    );
    process.exit(1);
  }
}

module.exports = { isValidTitle, TYPES };

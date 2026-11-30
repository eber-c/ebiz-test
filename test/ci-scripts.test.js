const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isValidTitle } = require('../scripts/ci/check-pr-title');
const { parseReleaseBranch, checkRelease } = require('../scripts/ci/release-version');

test('PR titles follow type(area): [S4-123] description', () => {
  for (const ok of [
    'feat(customers): [S4-101] show the creation date in the customer list',
    'fix: [S4-102] hide customers marked for deletion',
    'chore(release): [S4-900] promote S4-101 to QA',
    'feat(customers): [S4-201, S4-202] search customers by name',
    'Revert "feat(customers): [S4-101] show the creation date in the customer list"',
  ]) assert.ok(isValidTitle(ok), ok);

  for (const bad of [
    'Show creation date',
    'feat(customers): S4-101 no brackets',
    'feature(customers): [S4-101] wrong type',
    'WIP: [S4-101] work in progress',
    'feat(Customers): [S4-101] upper-case area',
  ]) assert.ok(!isValidTitle(bad), bad);
});

test('release/A.B.C.D gives tag vA.B.C.D and version A.B.C', () => {
  assert.deepEqual(parseReleaseBranch('release/1.1.0.0'), { release: '1.1.0.0', tag: 'v1.1.0.0', version: '1.1.0' });
  assert.throws(() => parseReleaseBranch('dev-next'));
  assert.deepEqual(checkRelease('release/1.0.0.1', { mtaVersion: '1.0.0', pkgVersion: '1.0.0' }).problems, []);
  assert.equal(checkRelease('release/1.1.0.0', { mtaVersion: '1.0.0', pkgVersion: '1.1.0' }).problems.length, 1);
});

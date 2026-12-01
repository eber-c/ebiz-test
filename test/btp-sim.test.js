const { test } = require('node:test');
const assert = require('node:assert/strict');
const lib = require('../scripts/btp-sim/lib');

const landscape = lib.loadLandscape();

test('the simulated landscape has the three provider subaccounts', () => {
  assert.equal(landscape.globalAccount, 'Integra Capital Group');
  assert.deepEqual(landscape.subaccounts.map((s) => s.name), ['EbizS4HDev', 'EbizS4HQa', 'EbizS4HProd']);
});

test('every GitHub environment points at an existing subaccount, space and .mtaext', () => {
  const envs = Object.entries(landscape.githubEnvironments).filter(([k]) => k !== '$comment');
  assert.deepEqual(envs.map(([k]) => k), ['dev', 'dev-next', 'qa', 'qa-next', 'production']);
  for (const [, env] of envs) {
    lib.resolveTarget(landscape, env.subaccount, env.space);
    assert.deepEqual(lib.checkMta(lib.readMta(lib.ROOT, env.mtaext)), [], env.mtaext);
  }
});

test('cf target fails for a subaccount or space that does not exist', () => {
  assert.throws(() => lib.resolveTarget(landscape, 'EbizS4HTest', 'ebiz-dev'), /Subaccount 'EbizS4HTest' not found/);
  assert.throws(() => lib.resolveTarget(landscape, 'EbizS4HQa', 'ebiz-dev'), /Space 'ebiz-dev' not found in subaccount EbizS4HQa/);
});

test('the MTA check catches version and extension mistakes', () => {
  const mta = lib.readMta(lib.ROOT, 'deploy/qa.mtaext');
  assert.equal(mta.id, 'ebiz-test');
  assert.equal(mta.module, 'ebiz-test-srv');
  assert.match(lib.checkMta({ ...mta, packageVersion: '9.9.9' })[0], /differs from package.json/);
  assert.match(lib.checkMta({ ...mta, extension: { ...mta.extension, extends: 'other' } })[0], /extends 'other'/);
});

test('each space gets its own route', () => {
  const mta = lib.readMta();
  assert.equal(lib.routeFor(mta, landscape, 'ebiz-qa-next'), 'ebiz-test-ebiz-qa-next.cfapps.btp-sim.local');
});

test('recording a deployment replaces the space and keeps the history', () => {
  const base = { subaccount: 'EbizS4HQa', space: 'ebiz-qa', mtaId: 'ebiz-test', environment: 'qa' };
  let state = lib.recordDeployment(undefined, { ...base, version: '1.0.0', branch: 'release/1.0.0.0', commit: 'a'.repeat(40) });
  state = lib.recordDeployment(state, { ...base, version: '1.1.0', branch: 'release/1.1.0.0', commit: 'b'.repeat(40) });
  const d = state.deployments['EbizS4HQa/ebiz-qa'];
  assert.equal(d.version, '1.1.0');
  assert.deepEqual(d.history.map((h) => h.version), ['1.0.0']);
  assert.equal(d.history[0].history, undefined);

  const md = lib.renderMarkdown(landscape, state);
  assert.match(md, /\| \*\*EbizS4HQa\*\* \(proposed\) \| ebiz-qa \| `ebiz-test` 1\.1\.0 \| `release\/1\.1\.0\.0` \| `qa` \| bbbbbbb \|/);
  assert.match(lib.renderText(landscape, state), /space ebiz-qa-next\s+\(nothing deployed\)/);
});

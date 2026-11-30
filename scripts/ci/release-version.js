'use strict';

/**
 * Release branch -> version and tag (used by the Deploy QA, Deploy QA-next and Deploy PROD
 * workflows). Same rule as the SAPS-4HANA repository:
 *
 *   release/A.B.C.D  ->  tag vA.B.C.D, and mta.yaml / package.json version A.B.C
 *
 *   node scripts/ci/release-version.js release/1.0.0.0
 *     checks mta.yaml and package.json, then prints `release=…`, `tag=…`, `version=…`
 *     (append to $GITHUB_OUTPUT). Exit 1 with a reason if anything does not match.
 */

const fs = require('fs');
const path = require('path');

const RELEASE_BRANCH = /^release\/(\d+)\.(\d+)\.(\d+)\.(\d+)$/;

function parseReleaseBranch(branch) {
  const m = RELEASE_BRANCH.exec(String(branch || ''));
  if (!m) throw new Error(`'${branch}' is not a release branch (expected release/A.B.C.D, e.g. release/1.0.0.0)`);
  const [major, minor, patch, hotfix] = m.slice(1).map(Number);
  const release = `${major}.${minor}.${patch}.${hotfix}`;
  return { release, tag: `v${release}`, version: `${major}.${minor}.${patch}` };
}

function readVersions(root) {
  const mtaText = fs.readFileSync(path.join(root, 'mta.yaml'), 'utf8');
  const mtaVersion = /^version:\s*['"]?([^'"\s]+)/m.exec(mtaText)?.[1];
  const pkgVersion = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
  return { mtaVersion, pkgVersion };
}

function checkRelease(branch, versions) {
  const parsed = parseReleaseBranch(branch);
  const problems = [];
  if (versions.mtaVersion !== parsed.version) {
    problems.push(`mta.yaml version is ${versions.mtaVersion}, expected ${parsed.version} for ${branch}`);
  }
  if (versions.pkgVersion !== parsed.version) {
    problems.push(`package.json version is ${versions.pkgVersion}, expected ${parsed.version} for ${branch}`);
  }
  return { ...parsed, problems };
}

if (require.main === module) {
  try {
    const result = checkRelease(process.argv[2], readVersions(path.join(__dirname, '..', '..')));
    if (result.problems.length) {
      console.error(result.problems.join('\n') + '\nBump the version on the release branch by PR.');
      process.exit(1);
    }
    console.log(`release=${result.release}\ntag=${result.tag}\nversion=${result.version}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

module.exports = { parseReleaseBranch, checkRelease, readVersions };

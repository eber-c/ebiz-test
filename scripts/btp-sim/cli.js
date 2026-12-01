#!/usr/bin/env node
'use strict';

/**
 * Simulated BTP deploy, used by .github/workflows/deploy-reusable.yml and locally.
 * Nothing leaves the machine: no BTP, no Cloud Foundry, no S/4 (the app starts with mocks).
 *
 *   node scripts/btp-sim/cli.js deploy dev                   local: target from btp-sim/landscape.json
 *   node scripts/btp-sim/cli.js deploy --environment qa --subaccount EbizS4HQa --space ebiz-qa \
 *        --mtaext deploy/qa.mtaext --branch release/1.0.0.0 --commit <sha> --record out.json
 *   node scripts/btp-sim/cli.js record out.json --state state.json
 *   node scripts/btp-sim/cli.js status [--state file] [--markdown] [--remote]
 *
 * A deploy does what `cf deploy` would check, in order:
 *   1. cf target: the subaccount and space exist in the simulated landscape;
 *   2. build: mta.yaml and the stage .mtaext are consistent, and the CDS model compiles;
 *   3. services: lists the services the MTA would create or bind;
 *   4. start: starts the app (S/4 mocked) and checks /customers/Customers answers;
 *   5. records which version, branch and commit now run in that space.
 * Local runs keep the state in .btp-sim/state.json; CI keeps it on the `btp-sim` branch.
 */

const fs = require('fs');
const net = require('net');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const lib = require('./lib');

const LOCAL_STATE = path.join(lib.ROOT, '.btp-sim', 'state.json');
const STATE_BRANCH = 'btp-sim';

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) args._.push(a);
    else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) args[a.slice(2)] = argv[++i];
    else args[a.slice(2)] = true;
  }
  return args;
}

const log = (msg = '') => console.log(msg);
const step = (msg) => console.log(`\n[btp-sim] ${msg}`);

function git(...args) {
  try {
    return execFileSync('git', args, { cwd: lib.ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

function readState(file) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { deployments: {} };
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function compileModel() {
  const cds = require('@sap/cds');
  cds.root = lib.ROOT;
  const csn = await cds.load('*', { root: lib.ROOT });
  const services = Object.keys(csn.definitions).filter((n) => csn.definitions[n].kind === 'service' && !csn.definitions[n]['@cds.external']);
  for (const service of services) cds.compile.to.edmx(csn, { service });
  return services;
}

/** Starts the app the way the CF nodejs buildpack would (`cds-serve`), with S/4 mocked. */
async function startAndProbe() {
  const port = await freePort();
  const serve = require.resolve('@sap/cds/bin/serve.js', { paths: [lib.ROOT] });
  const child = spawn(process.execPath, [serve, 'all', '--with-mocks', '--in-memory'], {
    cwd: lib.ROOT,
    env: { ...process.env, PORT: String(port), NODE_ENV: 'development' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (d) => (output += d));
  child.stderr.on('data', (d) => (output += d));
  const exited = new Promise((resolve) => child.on('exit', (code) => resolve(code)));

  try {
    const url = `http://localhost:${port}/customers/Customers?$top=3&$select=ID,Name`;
    const deadline = Date.now() + 60_000;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) break;
      try {
        const res = await fetch(url);
        if (res.ok) return { instances: '1/1', sample: (await res.json()).value };
      } catch {
        // not listening yet
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new Error(`The application did not start (health check ${url} failed).\n${output.trim()}`);
  } finally {
    child.kill();
    await exited;
  }
}

async function deploy(args) {
  const landscape = lib.loadLandscape();
  const preset = args._[0] ? landscape.githubEnvironments[args._[0]] : undefined;
  if (args._[0] && !preset) {
    throw new Error(`Unknown environment '${args._[0]}'. Known: ${Object.keys(landscape.githubEnvironments).filter((k) => k !== '$comment').join(', ')}`);
  }
  const environment = args.environment || args._[0];
  const subaccount = args.subaccount || preset?.subaccount;
  const space = args.space || preset?.space;
  const mtaext = args.mtaext || preset?.mtaext;
  const branch = args.branch || git('branch', '--show-current') || '(detached)';
  const commit = args.commit || git('rev-parse', 'HEAD') || 'uncommitted';
  if (!environment || !subaccount || !space || !mtaext) {
    throw new Error('Pass an environment name (dev, dev-next, qa, qa-next, production) or --environment, --subaccount, --space and --mtaext');
  }

  log(`Simulated BTP deploy. Nothing leaves this machine: no BTP, no Cloud Foundry, S/4 is mocked.`);

  step(`cf target   global account ${landscape.globalAccount} › subaccount ${subaccount} › space ${space}`);
  const target = lib.resolveTarget(landscape, subaccount, space);
  log(`  OK. ${target.space.purpose}.`);

  step(`mbt build   mta.yaml + ${mtaext}`);
  const mta = lib.readMta(lib.ROOT, mtaext);
  const problems = lib.checkMta(mta);
  if (problems.length) throw new Error(`MTA build failed:\n  - ${problems.join('\n  - ')}`);
  const services = await compileModel();
  log(`  OK. ${mta.id} ${mta.version} (extension ${mta.extension.id}); CDS services compiled: ${services.join(', ')}`);

  step(`cf deploy   ${mta.id}_${mta.version}.mtar -e ${mtaext} --delete-services=false`);
  for (const s of mta.services) log(`  Processing service "${s.name}" (${s.kind})... done`);
  log(`  Staging application "${mta.module}"... done`);
  log(`  Starting application "${mta.module}" (S/4 mocked; in BTP it would use the subscriber's EBIZ_S4HANA destination)...`);
  const probe = await startAndProbe();
  const route = lib.routeFor(mta, landscape, space);
  log(`  Application "${mta.module}" started: instances ${probe.instances}, health check GET /customers/Customers OK`);
  for (const c of probe.sample) log(`    ${c.ID}  ${c.Name}`);
  log(`  Route: https://${route}  (simulated, not reachable)`);
  log(`  Subscribers that now get ${mta.version}: ${target.subaccount.subscribers.join(', ')}`);

  const record = {
    environment,
    subaccount,
    space,
    mtaId: mta.id,
    extensionId: mta.extension.id,
    module: mta.module,
    version: mta.version,
    route,
    branch,
    commit,
    deployedAt: args.at || new Date().toISOString(),
    run: args.run || null,
  };

  if (args.record) {
    writeJson(path.resolve(args.record), record);
    step(`Deployment record written to ${args.record}`);
  } else {
    const file = path.resolve(args.state || LOCAL_STATE);
    writeJson(file, lib.recordDeployment(readState(file), record));
    step(`Recorded in ${path.relative(lib.ROOT, file)}. Landscape now:`);
    log(lib.renderText(landscape, readState(file)));
  }
  log(`\nProcess finished.`);
}

function record(args) {
  const [recordFile] = args._;
  if (!recordFile || !args.state) throw new Error('Usage: record <record.json> --state <state.json>');
  const file = path.resolve(args.state);
  writeJson(file, lib.recordDeployment(readState(file), JSON.parse(fs.readFileSync(recordFile, 'utf8'))));
}

function status(args) {
  const landscape = lib.loadLandscape();
  let state;
  if (args.remote) {
    git('fetch', '--quiet', 'origin', `+refs/heads/${STATE_BRANCH}:refs/remotes/origin/${STATE_BRANCH}`);
    const text = git('show', `origin/${STATE_BRANCH}:state.json`);
    if (!text) throw new Error(`No state on origin/${STATE_BRANCH} yet: nothing has been deployed by GitHub Actions.`);
    state = JSON.parse(text);
  } else {
    state = readState(path.resolve(args.state || LOCAL_STATE));
  }
  log(args.markdown ? lib.renderMarkdown(landscape, state) : lib.renderText(landscape, state));
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);
  if (command === 'deploy') return deploy(args);
  if (command === 'record') return record(args);
  if (command === 'status') return status(args);
  throw new Error('Usage: cli.js deploy|record|status (see the header of scripts/btp-sim/cli.js)');
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(`\n[btp-sim] FAILED: ${err.message}`);
    if (process.env.GITHUB_ACTIONS) console.log(`::error::${err.message.split('\n')[0]}`);
    process.exit(1);
  },
);

'use strict';

/**
 * Simulated BTP (BTP is not available for the demo). Pure functions used by cli.js and the tests:
 * the landscape (btp-sim/landscape.json), the MTA descriptors, and the deployment state that
 * records which version runs in which subaccount / space.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const HISTORY = 10;

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function loadLandscape(root = ROOT) {
  return readJson(path.join(root, 'btp-sim', 'landscape.json'));
}

/** Same checks `cf target` does: the subaccount and the space must exist. */
function resolveTarget(landscape, subaccount, space) {
  const names = landscape.subaccounts.map((s) => s.name);
  const sub = landscape.subaccounts.find((s) => s.name === subaccount);
  if (!sub) {
    throw new Error(`Subaccount '${subaccount}' not found in global account ${landscape.globalAccount}. Existing: ${names.join(', ')}`);
  }
  const sp = sub.spaces.find((s) => s.name === space);
  if (!sp) {
    throw new Error(`Space '${space}' not found in subaccount ${subaccount}. Existing: ${sub.spaces.map((s) => s.name).join(', ')}`);
  }
  return { subaccount: sub, space: sp };
}

/** Reads the few MTA fields the simulation needs (mta.yaml is small and flat enough for regexes). */
function readMta(root = ROOT, mtaextPath) {
  const mta = fs.readFileSync(path.join(root, 'mta.yaml'), 'utf8');
  const field = (text, name) => new RegExp(`^${name}:\\s*['"]?([^'"\\s#]+)`, 'm').exec(text)?.[1];
  const result = {
    id: field(mta, 'ID'),
    version: field(mta, 'version'),
    module: /^\s+- name:\s*(\S+)\s*\n\s+type:\s*nodejs/m.exec(mta)?.[1],
    route: /route:\s*(\S+)/.exec(mta)?.[1],
    services: [...mta.matchAll(/^\s+- name:\s*(\S+)\s*\n\s+type:\s*org\.cloudfoundry\.(managed|existing)-service/gm)]
      .map((m) => ({ name: m[1], kind: m[2] })),
    packageVersion: readJson(path.join(root, 'package.json')).version,
  };
  if (mtaextPath) {
    const file = path.join(root, mtaextPath);
    if (!fs.existsSync(file)) throw new Error(`Extension descriptor ${mtaextPath} not found`);
    const ext = fs.readFileSync(file, 'utf8');
    result.extension = { file: mtaextPath, id: field(ext, 'ID'), extends: field(ext, 'extends') };
  }
  return result;
}

/** What `mbt build` / `cf deploy` would refuse. Returns a list of problems (empty = OK). */
function checkMta(mta) {
  const problems = [];
  if (!mta.id) problems.push('mta.yaml has no ID');
  if (!mta.version) problems.push('mta.yaml has no version');
  if (mta.version !== mta.packageVersion) {
    problems.push(`mta.yaml version ${mta.version} differs from package.json version ${mta.packageVersion}`);
  }
  if (!mta.module) problems.push('mta.yaml has no nodejs module');
  if (mta.extension) {
    if (mta.extension.extends !== mta.id) {
      problems.push(`${mta.extension.file} extends '${mta.extension.extends}', expected '${mta.id}'`);
    }
    if (!mta.extension.id || mta.extension.id === mta.id) {
      problems.push(`${mta.extension.file} needs its own ID (e.g. ${mta.id}.dev)`);
    }
  }
  return problems;
}

function routeFor(mta, landscape, space) {
  return (mta.route || `${mta.id}-\${space}.\${default-domain}`)
    .replace('${space}', space)
    .replace('${default-domain}', landscape.domain);
}

function key(subaccount, space) {
  return `${subaccount}/${space}`;
}

/** Adds a deployment record to the state; keeps the last HISTORY deployments per space. */
function recordDeployment(state, record) {
  const next = { deployments: { ...(state?.deployments || {}) } };
  const k = key(record.subaccount, record.space);
  const previous = next.deployments[k];
  const history = previous ? [stripHistory(previous), ...(previous.history || [])].slice(0, HISTORY - 1) : [];
  next.deployments[k] = { ...record, history };
  return next;
}

function stripHistory({ history, ...rest }) {
  return rest;
}

function short(sha) {
  return sha ? String(sha).slice(0, 7) : '—';
}

function when(iso) {
  return iso ? iso.replace('T', ' ').slice(0, 16) + ' UTC' : '—';
}

/** The landscape as a tree, like the BTP cockpit: global account › subaccount › space › app. */
function renderText(landscape, state) {
  const lines = [`Global account: ${landscape.globalAccount}   (simulated BTP)`];
  landscape.subaccounts.forEach((sub, i) => {
    const lastSub = i === landscape.subaccounts.length - 1;
    lines.push(`${lastSub ? '└─' : '├─'} ${sub.name}  [${sub.stage}, ${sub.real === 'exists' ? 'exists in BTP' : 'proposed name'}]`);
    const pad = lastSub ? '   ' : '│  ';
    sub.spaces.forEach((sp) => {
      const d = state?.deployments?.[key(sub.name, sp.name)];
      const name = sp.name.padEnd(14);
      lines.push(d
        ? `${pad}├─ space ${name} ${d.mtaId} ${d.version}  from ${d.branch} @ ${short(d.commit)}  ${when(d.deployedAt)}`
        : `${pad}├─ space ${name} (nothing deployed)`);
    });
    lines.push(`${pad}└─ subscribers: ${sub.subscribers.join(', ')}`);
  });
  return lines.join('\n');
}

function renderMarkdown(landscape, state) {
  const rows = [];
  for (const sub of landscape.subaccounts) {
    for (const sp of sub.spaces) {
      const d = state?.deployments?.[key(sub.name, sp.name)];
      rows.push([
        `**${sub.name}**${sub.real === 'exists' ? '' : ' (proposed)'}`,
        sp.name + (sp.temporary ? ' (temporary)' : ''),
        d ? `\`${d.mtaId}\` ${d.version}` : '—',
        d ? `\`${d.branch}\`` : '—',
        d ? `\`${d.environment}\`` : '—',
        d ? short(d.commit) : '—',
        d ? when(d.deployedAt) : '—',
        sub.subscribers.join(', '),
      ]);
    }
  }
  return [
    `### Simulated BTP landscape — global account ${landscape.globalAccount}`,
    '',
    '| BTP subaccount | CF space | App | GitHub branch | GitHub environment | Commit | Deployed | Subscribers |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
    ...rows.map((r) => `| ${r.join(' | ')} |`),
    '',
  ].join('\n');
}

module.exports = {
  ROOT,
  loadLandscape,
  resolveTarget,
  readMta,
  checkMta,
  routeFor,
  recordDeployment,
  renderText,
  renderMarkdown,
  key,
};

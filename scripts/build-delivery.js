#!/usr/bin/env node
// Builds the archive you actually deliver to a buyer.
//
//   npm run package:delivery
//
// Excludes everything that is yours rather than theirs: git history, installed
// dependencies, your working database, .env, and the three seller documents.
// Output: Nyx_Store_<version>_delivery.zip (or .tar.gz where zip is unavailable).
//
// Note: Info-ZIP takes `-x <pattern>`; GNU tar takes `--exclude=<pattern>`.
// They are not interchangeable — passing `--exclude` to zip silently does nothing,
// which is exactly how node_modules once ended up in a 1.2 MB "delivery" archive.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const name = `Nyx_Store_${pkg.version}_delivery`;

// Paths (relative to the repo root) that must never reach a buyer.
const EXCLUDE = [
  'node_modules',
  '.git',
  'db.json',
  '.env',
  'docs/licensing.md',
  'docs/listing-copy.md',
  'docs/before-delivery.md'
];

// Things produced here, plus any stray database temp files.
const EXCLUDE_GLOBS = ['*.zip', '*.tar.gz', 'db.json.*'];

function buildZip() {
  const target = path.join(root, `${name}.zip`);
  fs.rmSync(target, { force: true });

  const patterns = [
    ...EXCLUDE.map(entry => `${entry}/*`),
    ...EXCLUDE,
    ...EXCLUDE_GLOBS
  ];

  execFileSync('zip', ['-r', '-q', '-X', target, '.', '-x', ...patterns], {
    cwd: root,
    stdio: 'inherit'
  });
  return target;
}

function buildTar() {
  const target = path.join(root, `${name}.tar.gz`);
  fs.rmSync(target, { force: true });

  const args = ['-czf', target];
  for (const entry of [...EXCLUDE, ...EXCLUDE_GLOBS]) args.push(`--exclude=${entry}`);
  args.push('.');
  execFileSync('tar', args, { cwd: root, stdio: 'inherit' });
  return target;
}

let archive;
try {
  archive = buildZip();
} catch {
  console.log('zip not available — falling back to tar.gz');
  archive = buildTar();
}

const relative = path.relative(root, archive);
const sizeKb = (fs.statSync(archive).size / 1024).toFixed(0);

console.log(`\nBuilt ${relative} (${sizeKb} KB)`);
console.log('Excluded: node_modules, .git, db.json, .env, and the three seller docs.');
console.log('\nNow run the clean-copy test from docs/before-delivery.md:');
console.log(`  mkdir -p /tmp/check && unzip -q ${relative} -d /tmp/check/nyx-store`);
console.log('  cd /tmp/check/nyx-store && npm install && npm test && npm start');

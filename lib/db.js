// Storage: one JSON document, two backends.
//
//   file (default)  — db.json on disk with serialized, atomic writes.
//                     For a VPS, Render, Railway, Docker, or local dev.
//   kv              — Upstash Redis over its REST API (what Vercel KV provides),
//                     selected when KV_REST_API_URL/KV_REST_API_TOKEN (or the
//                     UPSTASH_* names) are present. For serverless hosts, whose
//                     filesystem is ephemeral and read-only.
//
// Both expose the same async surface (read / write / transaction), so routes do
// not care which is active. Concurrency note: file mode serializes writes within
// the process; kv mode is a read-modify-write over the network and assumes low
// write concurrency (fine for a pilot store, not for a flash sale).
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..'); // repository root
const SEED_FILE = path.join(ROOT, 'db.seed.json');
const KV_KEY = process.env.NYX_KV_KEY || 'nyx:store:db';

function dbFile() {
  return process.env.NYX_DB_FILE || path.join(ROOT, 'db.json');
}

function kvUrl() {
  return process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
}

function kvToken() {
  return process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
}

function usesKv() {
  return Boolean(kvUrl() && kvToken());
}

function backend() {
  return usesKv() ? 'kv' : 'file';
}

// --- file backend ----------------------------------------------------------
function ensureFile() {
  const file = dbFile();
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.copyFileSync(SEED_FILE, file);
    console.log(`Seeded ${path.basename(file)} from db.seed.json`);
  }
  return file;
}

function readFileStore() {
  return JSON.parse(fs.readFileSync(ensureFile(), 'utf8'));
}

function writeFileStore(data) {
  const file = dbFile();
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

// --- kv backend ------------------------------------------------------------
async function kvCommand(command) {
  const response = await fetch(kvUrl(), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${kvToken()}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(command)
  });

  if (!response.ok) {
    throw new Error(`KV ${command[0]} failed with HTTP ${response.status}`);
  }

  const body = await response.json();
  if (body && body.error) throw new Error(`KV ${command[0]} error: ${body.error}`);
  return body ? body.result : null;
}

// --- public surface --------------------------------------------------------
async function read() {
  if (usesKv()) {
    const raw = await kvCommand(['GET', KV_KEY]);
    if (raw) return JSON.parse(raw);

    // First run against an empty store: seed it from the committed catalogue.
    const seed = fs.readFileSync(SEED_FILE, 'utf8');
    await kvCommand(['SET', KV_KEY, seed]);
    return JSON.parse(seed);
  }

  return readFileStore();
}

async function write(data) {
  const payload = JSON.stringify(data, null, 2);
  if (usesKv()) {
    await kvCommand(['SET', KV_KEY, payload]);
    return;
  }
  writeFileStore(data);
}

// Serialized read-modify-write within this process. `fn` receives the data
// object and may mutate it; whatever it returns is handed back to the caller.
let queue = Promise.resolve();

function transaction(fn) {
  const run = queue.then(async () => {
    const data = await read();
    const result = await fn(data);
    await write(data);
    return result;
  });

  queue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

module.exports = {
  dbFile,
  ensureFile,
  read,
  write,
  transaction,
  backend,
  usesKv
};

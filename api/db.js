// Minimal JSON persistence with serialized writes.
//
// Deliberately dependency-free: a file store is honest for a pilot, and the
// interface (read / transaction) is the seam you replace with Postgres or
// Supabase. Writes go through a single in-process queue and land atomically
// (temp file + rename), so an interrupted write cannot corrupt the database.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SEED_FILE = path.join(ROOT, 'db.seed.json');

function dbFile() {
  return process.env.NYX_DB_FILE || path.join(ROOT, 'db.json');
}

function ensureFile() {
  const file = dbFile();
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.copyFileSync(SEED_FILE, file);
    console.log(`Seeded ${path.basename(file)} from db.seed.json`);
  }
  return file;
}

function read() {
  const file = ensureFile();
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function write(data) {
  const file = dbFile();
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

// Serialized read-modify-write. `fn` receives the data object and may mutate it;
// whatever it returns is handed back to the caller.
let queue = Promise.resolve();

function transaction(fn) {
  const run = queue.then(async () => {
    const data = read();
    const result = await fn(data);
    write(data);
    return result;
  });
  // Keep the chain alive even if this transaction rejects.
  queue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

module.exports = { dbFile, ensureFile, read, write, transaction };

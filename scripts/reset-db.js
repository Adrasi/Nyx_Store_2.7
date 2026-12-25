// Nyx Store 3.0 — Reset the local json-server database
// Copies the committed seed (db.seed.json) over the working database (db.json).
// Run with: npm run db:reset
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const seed = path.join(root, 'db.seed.json');
const target = path.join(root, 'db.json');

if (!fs.existsSync(seed)) {
  console.error('Missing db.seed.json — cannot reset the database.');
  process.exit(1);
}

fs.copyFileSync(seed, target);
console.log('db.json reset from db.seed.json');

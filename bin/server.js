// Node entry point — for a VPS, Render, Railway, Fly, Docker, or local dev.
//
// It lives in bin/ rather than the repository root on purpose: Vercel's Node
// preset adopts a root-level server.js as the whole deployment's handler, which
// would bypass api/[...path].js. Keep it out of the root.
const db = require('../lib/db');
const { createApp } = require('../lib/app');

if (require.main === module) {
  db.ensureFile();

  const PORT = process.env.PORT || 3000;
  const server = createApp();

  server.listen(PORT, () => {
    console.log(`Nyx Store API running on port ${PORT}`);
    if (!process.env.PAYSTACK_SECRET_KEY) {
      console.log('PAYSTACK_SECRET_KEY not set — card payments will stay pending (test mode).');
    }
  });
}

module.exports = { createApp };

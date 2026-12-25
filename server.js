// Node entry point — for a VPS, Render, Railway, Fly, Docker, or local dev.
// On Vercel the same app is served by api/[...path].js instead.
const db = require('./lib/db');
const { createApp } = require('./lib/app');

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

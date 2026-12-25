// Vercel serverless entry point.
//
// Everything under /api/* is handled by this single function, which wraps the
// same Express app the Node server uses. Keeping the app in one place is why
// lib/ holds the modules: any .js file in api/ would become a public function.
//
// Requires persistent storage to be useful — see docs/deployment-vercel.md.
const { createApp } = require('../lib/app');

const app = createApp();

module.exports = (req, res) => {
  // Vercel's dynamic segment is also exposed as req.query.path. If the incoming
  // URL has already been rewritten to the function path, rebuild the original
  // request path so Express routes match.
  const segments = req.query && req.query.path;

  if (Array.isArray(segments) && segments.length) {
    const queryIndex = req.url.indexOf('?');
    const search = queryIndex === -1 ? '' : req.url.slice(queryIndex);
    req.url = '/api/' + segments.map(encodeURIComponent).join('/') + search;
  }

  return app(req, res);
};

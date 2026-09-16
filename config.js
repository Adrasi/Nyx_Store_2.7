// Nyx Store — shared config
// Single source of truth for the backend API URL.
// Load this BEFORE any other script that talks to the API
// (auth.js, script.js, checkout.js, success.js, orders.html inline script).

var API_URL = (function () {
  var isLocal =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

  if (isLocal) {
    return 'http://localhost:3000';
  }

  // TODO: replace with your real Render backend URL once deployed
  return 'https://nyx-store-api.onrender.com';
})();

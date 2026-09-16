// API_URL now comes from config.js (loaded before this file)

function getCurrentUser() {
  try { return JSON.parse(localStorage.getItem('nyxCurrentUser') || 'null'); }
  catch { return null; }
}

function updateAccountLinks() {
  const user = getCurrentUser();
  document.querySelectorAll('#accountLink').forEach(link => {
    if (user) { link.href = 'account.html'; link.textContent = user.name || 'Account'; }
    else { link.href = 'login.html'; link.textContent = 'Login'; }
  });
}

document.addEventListener('DOMContentLoaded', updateAccountLinks);

function authRedirect() {
  const params = new URLSearchParams(location.search);
  return params.get('redirect') || 'index.html';
}

async function hashPassword(password) {
  const data = new TextEncoder().encode(password);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2,'0')).join('');
}

async function loginUser(email, password) {
  const r = await fetch(`${API_URL}/users?email=${encodeURIComponent(email)}`);
  if (!r.ok) throw Error('Could not reach server');
  const users = await r.json();
  const passwordHash = await hashPassword(password);
  const user = users.find(u => u.email.toLowerCase() === email.toLowerCase() && u.passwordHash === passwordHash);
  if (!user) throw Error('Invalid email or password');
  const safe = { id: user.id, name: user.name, email: user.email };
  localStorage.setItem('nyxCurrentUser', JSON.stringify(safe));
  return safe;
}

async function registerUser(name, email, password) {
  const check = await fetch(`${API_URL}/users?email=${encodeURIComponent(email)}`);
  if (!check.ok) throw Error('Could not reach server');
  if ((await check.json()).length) throw Error('An account with that email already exists');
  const passwordHash = await hashPassword(password);
  const r = await fetch(`${API_URL}/users`, {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ name, email: email.toLowerCase(), passwordHash, createdAt:new Date().toISOString() })
  });
  if (!r.ok) throw Error('Could not create account');
  const user = await r.json();
  const safe = { id:user.id, name:user.name, email:user.email };
  localStorage.setItem('nyxCurrentUser', JSON.stringify(safe));
  return safe;
}

function logoutUser() { localStorage.removeItem('nyxCurrentUser'); location.href='index.html'; }

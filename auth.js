// API_URL now comes from config.js (loaded before this file)

function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem('nyxCurrentUser') || 'null');
  } catch {
    return null;
  }
}

function updateAccountLinks() {
  const user = getCurrentUser();
  document.querySelectorAll('#accountLink').forEach(link => {
    if (user) {
      link.href = 'account.html';
      link.textContent = user.name || 'Account';
    } else {
      link.href = 'login.html';
      link.textContent = 'Login';
    }
  });
}

document.addEventListener('DOMContentLoaded', updateAccountLinks);

function authRedirect() {
  const params = new URLSearchParams(location.search);
  const target = params.get('redirect') || 'index.html';
  // Prevent external open redirects
  if (/^(https?:)?\/\//i.test(target)) return 'index.html';
  return target;
}

async function hashPassword(password) {
  const data = new TextEncoder().encode(password);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

async function loginUser(email, password) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !password) throw Error('Email and password are required');

  const r = await fetch(`${API_URL}/users?email=${encodeURIComponent(cleanEmail)}`);
  if (!r.ok) throw Error('Could not reach server');

  const users = await r.json();
  const passwordHash = await hashPassword(password);
  const user = users.find(
    u => String(u.email || '').toLowerCase() === cleanEmail && u.passwordHash === passwordHash
  );
  if (!user) throw Error('Invalid email or password');

  const safe = { id: user.id, name: user.name, email: user.email };
  localStorage.setItem('nyxCurrentUser', JSON.stringify(safe));
  return safe;
}

async function registerUser(name, email, password) {
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();

  if (!cleanName) throw Error('Name is required');
  if (!cleanEmail) throw Error('Email is required');
  if (String(password || '').length < 6) throw Error('Password must be at least 6 characters');

  const check = await fetch(`${API_URL}/users?email=${encodeURIComponent(cleanEmail)}`);
  if (!check.ok) throw Error('Could not reach server');
  if ((await check.json()).length) throw Error('An account with that email already exists');

  const passwordHash = await hashPassword(password);
  const r = await fetch(`${API_URL}/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: cleanName,
      email: cleanEmail,
      passwordHash,
      createdAt: new Date().toISOString()
    })
  });
  if (!r.ok) throw Error('Could not create account');

  const user = await r.json();
  const safe = { id: user.id, name: user.name, email: user.email };
  localStorage.setItem('nyxCurrentUser', JSON.stringify(safe));
  return safe;
}

function logoutUser() {
  localStorage.removeItem('nyxCurrentUser');
  location.href = 'index.html';
}

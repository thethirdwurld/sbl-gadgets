// Simple admin credentials - change these as needed
const ADMIN_CREDENTIALS = [
  { username: 'sharmaine', password: 'meng2026' },
  { username: 'nicole', password: 'nics2026' },
];

function login(username, password) {
  const match = ADMIN_CREDENTIALS.find(c => c.username === username && c.password === password);
  if (match) {
    localStorage.setItem('sbl_auth', 'true');
    localStorage.setItem('sbl_user', username);
    return true;
  }
  return false;
}

function logout() {
  localStorage.removeItem('sbl_auth');
  localStorage.removeItem('sbl_user');
  window.location.href = 'login.html';
}

function requireAuth() {
  if (localStorage.getItem('sbl_auth') !== 'true') {
    window.location.href = 'login.html';
  }
}

function getUser() {
  return localStorage.getItem('sbl_user') || 'Admin';
}
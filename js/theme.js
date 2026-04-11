function applyTheme() {
  const theme = localStorage.getItem('sbl_theme') || 'light';
  document.documentElement.setAttribute('data-theme', theme);
}

function toggleTheme() {
  const current = localStorage.getItem('sbl_theme') || 'light';
  const next = current === 'light' ? 'dark' : 'light';
  localStorage.setItem('sbl_theme', next);
  document.documentElement.setAttribute('data-theme', next);
  updateThemeBtn();
}

function updateThemeBtn() {
  const theme = localStorage.getItem('sbl_theme') || 'light';
  const btns = document.querySelectorAll('.theme-toggle, .theme-toggle-login');
  btns.forEach(btn => {
    btn.innerHTML = theme === 'dark' ? '☀️' : '🌙';
  });
}

// Apply on load immediately
applyTheme();
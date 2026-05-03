// sidebar.js - generates sidebar HTML and handles nav highlighting
function buildSidebar(activePage) {
  const nav = [
    { id: 'dashboard', label: 'Dashboard', icon: '📊', href: 'dashboard.html' },
    { id: 'inventory', label: 'Inventory', icon: '📦', href: 'inventory.html' },
    { id: 'sold-items', label: 'Sold Items', icon: '✅', href: 'sold-items.html' },
    { id: 'restock', label: 'Restock', icon: '🔄', href: 'restock.html' },
    { id: 'sales', label: 'Sales Record', icon: '💰', href: 'sales.html' },
    { id: 'expenses', label: 'Expenses', icon: '🧾', href: 'expenses.html' },
    { id: 'summary', label: 'Branch Summary', icon: '🏪', href: 'summary.html' },
  ];

  const navHTML = nav.map(n => `
    <a href="${n.href}" class="nav-item ${n.id === activePage ? 'active' : ''}">
      <span class="nav-icon">${n.icon}</span> ${n.label}
    </a>
  `).join('');

  return `
    <button class="hamburger" id="hamburger" onclick="toggleSidebar()">
      <span></span><span></span><span></span>
    </button>
    <div class="sidebar-overlay" id="sidebarOverlay" onclick="toggleSidebar()"></div>
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-header">
        <img src="img/sbl-logo.png" alt="SBL" class="sidebar-logo" onerror="this.style.display='none'"/>
        <div class="sidebar-brand"><span>SBL Gadgets</span></div>
      </div>
      <nav class="sidebar-nav">
        ${navHTML}
      </nav>
      <div class="sidebar-footer">
        <button class="theme-toggle" onclick="toggleTheme(); updateThemeBtn();">🌙 Dark Mode</button>
        <button class="btn-logout" onclick="logout()">⏻ Logout</button>
        <div style="font-size:.7rem;color:var(--muted);text-align:center;margin-top:8px;font-style:italic;">
          Logged in as: <b>${getUser()}</b>
        </div>
      </div>
    </aside>
  `;
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('sidebarOverlay').classList.toggle('open');
}
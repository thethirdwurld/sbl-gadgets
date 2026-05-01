// ==================== SUPABASE CONFIG ====================
const SUPABASE_URL = 'https://xfbmpihowvdrfgvkwhus.supabase.co';
const SUPABASE_KEY = 'sb_publishable_U0Ja05cQBJlZcCafs-Zh0Q_S5D96_nf';

const BRANCHES = ['Cubao', 'Monumento', 'NS'];
const TYPES = ['Android', 'iPad', 'iPhone', 'Laptop'];
const CAPACITIES = ['128GB','256GB','512GB','1TB'];
const CONDITIONS = ['Brand New', 'Like New', 'Good', 'Fair', 'Refurbished'];

// ==================== HTTP HELPERS ====================
async function sbFetch(path, options = {}) {
  const url = `${SUPABASE_URL}/rest/v1/${path}`;

  const headers = {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
  };

  if (options.prefer) headers.Prefer = options.prefer;

  const res = await fetch(url, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Supabase error: ${res.status} - ${err}`);
  }

  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function sbGet(table, query = '') {
  const q = query ? `${query}&order=created_at.desc` : 'order=created_at.desc';
  return sbFetch(`${table}?${q}`);
}

async function sbPost(table, body) {
  return sbFetch(table, {
    method: 'POST',
    prefer: 'return=representation',
    body: JSON.stringify(body),
  });
}

async function sbPatch(table, id, body) {
  return sbFetch(`${table}?id=eq.${id}`, {
    method: 'PATCH',
    prefer: 'return=representation',
    body: JSON.stringify(body),
  });
}

async function sbDelete(table, id) {
  return sbFetch(`${table}?id=eq.${id}`, {
    method: 'DELETE',
  });
}

// ==================== MAPPERS ====================
function mapItemToDb(item) {
  return {
    item_name: item.itemName,
    type: item.type,
    capacity: item.capacity || null,
    color: item.color || null,
    branch: item.branch,
    quantity: parseInt(item.quantity) || 0,
    condition: item.condition || null,
    ios_version: item.iosVersion || null,
    battery_health: item.batteryHealth || null,
    imei1: item.imei1 || null,
    imei2: item.imei2 || null,
    capital: parseFloat(item.capital) || 0,
    price: parseFloat(item.price) || 0,
  };
}

// ==================== INVENTORY ====================
async function getInventory(filters = {}) {
  const q = [];

  if (filters.type) q.push(`type=eq.${encodeURIComponent(filters.type)}`);
  if (filters.branch) q.push(`branch=eq.${encodeURIComponent(filters.branch)}`);

  return sbGet('inventory', q.join('&'));
}

async function getItemById(id) {
  const rows = await sbFetch(`inventory?id=eq.${id}`);
  return rows && rows[0] ? rows[0] : null;
}

async function addItem(item) {
  const rows = await sbPost('inventory', mapItemToDb(item));
  return rows && rows[0] ? rows[0] : null;
}

async function updateItem(id, item) {
  const rows = await sbPatch('inventory', id, mapItemToDb(item));
  return rows && rows[0] ? rows[0] : null;
}

async function deleteItem(id) {
  return sbDelete('inventory', id);
}

async function adjustQuantity(id, delta) {
  const item = await getItemById(id);
  if (!item) return;

  const newQty = Math.max(0, (item.quantity || 0) + delta);
  return sbPatch('inventory', id, { quantity: newQty });
}

// ==================== SALES ====================
async function getSales(filters = {}) {
  const q = [];

  if (filters.branch) q.push(`branch=eq.${encodeURIComponent(filters.branch)}`);
  if (filters.from) q.push(`date=gte.${filters.from}`);
  if (filters.to) q.push(`date=lte.${filters.to}`);

  return sbGet('sales', q.join('&'));
}

async function addSale(sale) {
  await adjustQuantity(sale.itemId, -(parseInt(sale.quantitySold) || 0));

  const rows = await sbPost('sales', {
    date: sale.date,
    branch: sale.branch,
    item_id: sale.itemId || null,
    item_name: sale.itemName,
    item_capacity: sale.itemCapacity || null,
    quantity_sold: parseInt(sale.quantitySold) || 0,
    price_per_unit: parseFloat(sale.pricePerUnit) || 0,
    total_price: parseFloat(sale.totalPrice) || 0,
    capital_per_unit: parseFloat(sale.capitalPerUnit) || 0,
    profit: parseFloat(sale.profit) || 0,
    imei: sale.imei || null,
  });

  return rows && rows[0] ? rows[0] : null;
}

async function deleteSale(id) {
  const rows = await sbFetch(`sales?id=eq.${id}`);
  const sale = rows && rows[0] ? rows[0] : null;

  if (sale && sale.item_id) {
    await adjustQuantity(sale.item_id, parseInt(sale.quantity_sold) || 0);
  }

  return sbDelete('sales', id);
}

// ==================== EXPENSES ====================
async function getExpenses(filters = {}) {
  const q = [];

  if (filters.branch) q.push(`branch=eq.${encodeURIComponent(filters.branch)}`);
  if (filters.from) q.push(`date=gte.${filters.from}`);
  if (filters.to) q.push(`date=lte.${filters.to}`);

  return sbGet('expenses', q.join('&'));
}

async function addExpense(exp) {
  const rows = await sbPost('expenses', {
    date: exp.date,
    branch: exp.branch,
    description: exp.description,
    amount: parseFloat(exp.amount) || 0,
  });

  return rows && rows[0] ? rows[0] : null;
}

async function deleteExpense(id) {
  return sbDelete('expenses', id);
}

async function clearAllExpenses() {
  return sbFetch('expenses?id=neq.00000000-0000-0000-0000-000000000000', {
    method: 'DELETE',
  });
}

// ==================== COMPUTED ====================
async function getDashboardStats() {
  const inv = await getInventory();

  const totalUnits = inv.reduce((s, i) => s + (i.quantity || 0), 0);
  const lowStock = inv.filter(i => (i.quantity || 0) < 10 && (i.quantity || 0) > 0);
  const outOfStock = inv.filter(i => (i.quantity || 0) === 0);

  return {
    totalUnits,
    lowStock,
    outOfStock,
    totalItems: inv.length,
    inv,
  };
}

async function getBranchSummary(dateFrom, dateTo) {
  const [allSales, allExp, allInv] = await Promise.all([
    getSales({ from: dateFrom, to: dateTo }),
    getExpenses({ from: dateFrom, to: dateTo }),
    getInventory(),
  ]);

  return BRANCHES.map(branch => {
    const bSales = allSales.filter(s => s.branch === branch);
    const bExp = allExp.filter(e => e.branch === branch);

    const cash = bSales.reduce((s, x) => s + (parseFloat(x.total_price) || 0), 0);
    const expenses = bExp.reduce((s, x) => s + (parseFloat(x.amount) || 0), 0);
    const remainder = cash - expenses;

    const onHandUnits = allInv
      .filter(i => i.branch === branch)
      .reduce((s, i) => s + (i.quantity || 0), 0);

    return {
      branch,
      cash,
      expenses,
      remainder,
      onHandCash: remainder,
      onHandUnits,
    };
  });
}

// ==================== UTILS ====================
function peso(n) {
  return '₱' + parseFloat(n || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function today() {
  return new Date().toISOString().split('T')[0];
}

function formatDate(d) {
  if (!d) return '';

  return new Date(d + 'T00:00:00').toLocaleDateString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function showLoading(tbodyId, cols) {
  const el = document.getElementById(tbodyId);

  if (el) {
    el.innerHTML = `
      <tr>
        <td colspan="${cols}" style="text-align:center;padding:30px;color:var(--muted);font-style:italic;font-size:.85rem;">
          ⏳ Loading...
        </td>
      </tr>
    `;
  }
}

function showError(tbodyId, cols, msg) {
  const el = document.getElementById(tbodyId);

  if (el) {
    el.innerHTML = `
      <tr>
        <td colspan="${cols}">
          <div class="empty-state">
            <div class="emoji">⚠️</div>
            <p style="color:var(--danger)">${msg}</p>
          </div>
        </td>
      </tr>
    `;
  }
}
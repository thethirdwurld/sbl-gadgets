// ==================== SUPABASE CONFIG ====================
const SUPABASE_URL = 'https://xfbmpihowvdrfgvkwhus.supabase.co';
const SUPABASE_KEY = 'sb_publishable_U0Ja05cQBJlZcCafs-Zh0Q_S5D96_nf';

const BACKJOB = 'Backjob';
const SELLING_BRANCHES = ['Cubao', 'Dau', 'Gadget Master', 'Monumento', 'NS', 'Office', 'Tarlac'];
const BRANCHES = [...SELLING_BRANCHES, BACKJOB];

// Fills every <select data-branches="all|selling"> on the page
document.querySelectorAll('select[data-branches]').forEach(sel => {
  const list = sel.dataset.branches === 'all' ? BRANCHES : SELLING_BRANCHES;
  list.forEach(b => sel.add(new Option(b, b)));
});
const TYPES = ['Android', 'iPad', 'iPhone', 'Laptop'];
const CAPACITIES = ['128GB','256GB','512GB','1TB'];
const CONDITIONS = ['Brand New', 'Like New', 'Good', 'Fair', 'Refurbished'];
const PAYMENT_METHODS = ['Cash', 'Bank Transfer', 'Credit Card', 'GGives', 'BillEase', 'SPayLater', 'Skyro'];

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

async function sbGet(table, query = '', order = 'created_at.desc') {
  const q = query ? `${query}&order=${order}` : `order=${order}`;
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
    sold: item.sold === true ? true : false,
    sold_date: item.soldDate || null,
  };
}

// ==================== INVENTORY ====================
async function getInventory(filters = {}) {
  const q = [];

  if (filters.type) q.push(`type=eq.${encodeURIComponent(filters.type)}`);
  if (filters.branch) q.push(`branch=eq.${encodeURIComponent(filters.branch)}`);

  // Default: only show available inventory.
  // Use getInventory({ includeSold: true }) when you need sold/history records.
  if (!filters.includeSold) {
    q.push('sold=eq.false');
  }

  return sbGet('inventory', q.join('&'));
}

async function getItemById(id) {
  const rows = await sbFetch(`inventory?id=eq.${id}`);
  return rows && rows[0] ? rows[0] : null;
}

async function addItem(item) {
  const inventoryRows = await sbPost('inventory', mapItemToDb(item));
  const inventoryItem = inventoryRows && inventoryRows[0] ? inventoryRows[0] : null;

  if (!inventoryItem) return null;

  const productKey = [
    item.itemName || '',
    item.type || '',
    item.capacity || '',
    item.color || '',
    item.branch || '',
    item.condition || '',
    item.iosVersion || '',
    item.batteryHealth || '',
    parseFloat(item.capital) || 0,
    parseFloat(item.price) || 0,
  ].join('|');

  let products = await sbGet(
    'inventory_products',
    `product_key=eq.${encodeURIComponent(productKey)}`
  );

  let product = products && products[0];

  if (!product) {
    const createdProducts = await sbPost('inventory_products', {
      product_key: productKey,
      item_name: item.itemName,
      type: item.type,
      capacity: item.capacity || null,
      color: item.color || null,
      branch: item.branch,
      condition: item.condition || null,
      ios_version: item.iosVersion || null,
      battery_health: item.batteryHealth || null,
      capital: parseFloat(item.capital) || 0,
      price: parseFloat(item.price) || 0,
      quantity: 0,
    });

    product = createdProducts && createdProducts[0];
  }

  const qty = parseInt(item.quantity) || 1;

  for (let i = 0; i < qty; i++) {
    await sbPost('inventory_units', {
      product_id: product.id,
      source_inventory_id: `${inventoryItem.id}-${i + 1}`,
      imei1: item.imei1 || null,
      imei2: item.imei2 || null,
      status: 'available',
      branch: item.branch,
      item_name: item.itemName,
      capacity: item.capacity || null,
      color: item.color || null,
      capital: parseFloat(item.capital) || 0,
      price: parseFloat(item.price) || 0,
    });
  }

  await sbPatch('inventory_products', product.id, {
    quantity: (parseInt(product.quantity) || 0) + qty,
  });

  return inventoryItem;
}

async function updateItem(id, item) {
  const current = await getItemById(id);

  const rows = await sbPatch('inventory', id, {
    ...mapItemToDb(item),
    sold: current?.sold === true,
    sold_date: current?.sold_date || null,
  });

  const updatedInventory = rows && rows[0] ? rows[0] : null;

  if (updatedInventory) {
    await syncInventoryEditToProductTables(id, item, updatedInventory);
  }

  return updatedInventory;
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

async function markInventorySold(id) {
  const item = await getItemById(id);
  if (!item) return null;

  const currentQty = parseInt(item.quantity) || 0;
  const newQty = Math.max(0, currentQty - 1);

  const rows = await sbPatch('inventory', id, {
    quantity: newQty,
    sold: newQty <= 0,
    sold_date: newQty <= 0 ? today() : null,
  });

  return rows && rows[0] ? rows[0] : null;
}

async function restoreInventoryFromSale(sale) {
  if (!sale || !sale.inventory_id) return;

  const item = await getItemById(sale.inventory_id);
  if (!item) return;

  const qty = (parseInt(item.quantity) || 0) + (parseInt(sale.quantity_sold) || 1);

  await sbPatch('inventory', sale.inventory_id, {
    quantity: qty,
    sold: false,
    sold_date: null,
  });
}

// ==================== SALES ====================
async function getSales(filters = {}) {
  const q = [];

  if (filters.branch) q.push(`branch=eq.${encodeURIComponent(filters.branch)}`);
  if (filters.from) q.push(`date=gte.${filters.from}`);
  if (filters.to) q.push(`date=lte.${filters.to}`);

  return sbGet('sales', q.join('&'), 'date.desc,created_at.desc');
}

async function addSale(sale) {
  const item = await getItemById(sale.itemId);

  if (!item) {
    throw new Error('Inventory item not found.');
  }

  if (item.sold === true) {
    throw new Error('This unit is already marked as sold.');
  }

  const rows = await sbPost('sales', {
    date: sale.date,
    branch: sale.branch,
    item_id: sale.itemId || null,
    inventory_id: String(sale.itemId || ''),
    item_name: sale.itemName,
    item_capacity: sale.itemCapacity || null,
    quantity_sold: 1,
    price_per_unit: parseFloat(sale.pricePerUnit) || 0,
    total_price: parseFloat(sale.totalPrice) || 0,
    capital_per_unit: parseFloat(sale.capitalPerUnit) || 0,
    profit: parseFloat(sale.profit) || 0,
    imei: sale.imei || null,
    payment_method: sale.paymentMethod || 'Cash',
  });

  await markInventorySold(sale.itemId);

  return rows && rows[0] ? rows[0] : null;
}

async function deleteSale(id) {
  const rows = await sbFetch(`sales?id=eq.${id}`);
  const sale = rows && rows[0] ? rows[0] : null;

  if (sale && sale.inventory_id) {
    await sbPatch('inventory', sale.inventory_id, {
      sold: false,
      sold_date: null,
      quantity: 1
    });
  }

  return sbDelete('sales', id);
}

// ==================== EXPENSES ====================
async function getExpenses(filters = {}) {
  const q = [];

  if (filters.branch) q.push(`branch=eq.${encodeURIComponent(filters.branch)}`);
  if (filters.from) q.push(`date=gte.${filters.from}`);
  if (filters.to) q.push(`date=lte.${filters.to}`);

  return sbGet('expenses', q.join('&'), 'date.desc,created_at.desc');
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

function buildPaymentSummary(sales) {
  const summary = {};

  PAYMENT_METHODS.forEach(method => {
    summary[method] = 0;
  });

  sales.forEach(s => {
    const method = s.payment_method || 'Cash';
    if (!summary[method]) summary[method] = 0;
    summary[method] += parseFloat(s.total_price) || 0;
  });

  return summary;
}

async function getBranchSummary(dateFrom, dateTo) {
  const [allSales, allExp, allInv] = await Promise.all([
    getSales({ from: dateFrom, to: dateTo }),
    getExpenses({ from: dateFrom, to: dateTo }),
    getInventory(),
  ]);

  return SELLING_BRANCHES.map(branch => {
    const bSales = allSales.filter(s => s.branch === branch);
    const bExp = allExp.filter(e => e.branch === branch);

    const paymentSummary = buildPaymentSummary(bSales);
    const totalSales = bSales.reduce((s, x) => s + (parseFloat(x.total_price) || 0), 0);
    const cash = paymentSummary.Cash || 0;
    const expenses = bExp.reduce((s, x) => s + (parseFloat(x.amount) || 0), 0);
    const grossProfit = bSales.reduce((s, x) => s + (parseFloat(x.profit) || 0), 0);
    const netProfit = grossProfit - expenses;
    const remainder = cash - expenses;

    const onHandUnits = allInv
      .filter(i => i.branch === branch)
      .reduce((s, i) => s + (i.quantity || 0), 0);

    return {
      branch,
      cash,
      totalSales,
      expenses,
      remainder,
      onHandCash: remainder,
      onHandUnits,
      paymentSummary,
      grossProfit,
      netProfit,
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

// ==================== COMPATIBILITY HELPERS ====================
function normalizeBranchParam(branch) {
  return branch || undefined;
}

function getPaymentMethodTotal(paymentSummary, method) {
  return paymentSummary && paymentSummary[method]
    ? paymentSummary[method]
    : 0;
}

// ==================== NEW PRODUCT + UNIT SYSTEM ====================

async function getProducts(branch) {
  const q = branch
    ? `branch=eq.${encodeURIComponent(branch)}`
    : '';

  return sbGet('inventory_products', q);
}

async function getAvailableUnitsByProduct(productId) {
  return sbGet(
    'inventory_units',
    `product_id=eq.${productId}&status=eq.available`
  );
}

async function markUnitSold(unitId) {
  const unitRows = await sbFetch(`inventory_units?id=eq.${unitId}`);
  const unit = unitRows && unitRows[0];

  await sbPatch('inventory_units', unitId, {
    status: 'sold',
    sold_date: today(),
  });

  if (unit && unit.source_inventory_id) {
    const inventoryId = normalizeSourceInventoryId(unit.source_inventory_id);

    await sbPatch('inventory', inventoryId, {
      quantity: 0,
      sold: true,
      sold_date: today(),
    });
  }

  return unit;
}

async function decreaseProductQuantity(productId) {
  const rows = await sbFetch(`inventory_products?id=eq.${productId}`);
  const product = rows && rows[0];

  if (!product) return;

  const newQty = Math.max(0, (product.quantity || 0) - 1);

  await sbPatch('inventory_products', productId, {
    quantity: newQty,
  });
}

function normalizeSourceInventoryId(sourceId) {
  if (!sourceId) return null;
  return String(sourceId).replace(/-\d+$/, '');
}

async function syncInventoryEditToProductTables(inventoryId, item, updatedInventory) {
  const unitRows = await sbFetch(`inventory_units?source_inventory_id=eq.${inventoryId}`);
  const unit = unitRows && unitRows[0];

  if (!unit) return;

  await sbPatch('inventory_units', unit.id, {
    branch: item.branch,
    item_name: item.itemName,
    capacity: item.capacity || null,
    color: item.color || null,
    capital: parseFloat(item.capital) || 0,
    price: parseFloat(item.price) || 0,
    imei1: item.imei1 || null,
    imei2: item.imei2 || null,
    status: updatedInventory.sold === true ? 'sold' : 'available',
    sold_date: updatedInventory.sold_date || null,
  });

  if (unit.product_id) {
    await sbPatch('inventory_products', unit.product_id, {
      item_name: item.itemName,
      type: item.type,
      capacity: item.capacity || null,
      color: item.color || null,
      branch: item.branch,
      condition: item.condition || null,
      ios_version: item.iosVersion || null,
      battery_health: item.batteryHealth || null,
      capital: parseFloat(item.capital) || 0,
      price: parseFloat(item.price) || 0,
    });
  }
}

// ==================== UNIT MOVES (branch / backjob) ====================
async function getUnitMoves() {
  return sbGet('unit_moves');
}

async function moveUnit(item, toBranch, note) {
  // Log first: if logging fails, the unit stays where it is
  const rows = await sbPost('unit_moves', {
    inventory_id: String(item.id),
    item_name: item.item_name,
    imei: item.imei1 || item.imei2 || null,
    from_branch: item.branch,
    to_branch: toBranch,
    note: note || null,
  });
  try {
    await sbPatch('inventory', item.id, { branch: toBranch });
  } catch (e) {
    await sbDelete('unit_moves', rows[0].id);
    throw e;
  }
}

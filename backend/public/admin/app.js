// Superlight Admin Dashboard App

const API_BASE = '/api';
let authToken = localStorage.getItem('superlight_admin_token') || null;
let currentAdmin = null;
try {
  const cachedAdmin = localStorage.getItem('superlight_admin_user');
  if (cachedAdmin) currentAdmin = JSON.parse(cachedAdmin);
} catch (e) {}
let allCategories = [];
let allProducts = [];
let allBrands = [];

// DOM Elements
const loginScreen = document.getElementById('loginScreen');
const adminApp = document.getElementById('adminApp');
const loginForm = document.getElementById('loginForm');
const loginAlert = document.getElementById('loginAlert');
const logoutBtn = document.getElementById('logoutBtn');
const navItems = document.querySelectorAll('.nav-item');
const pageTitle = document.getElementById('pageTitle');

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
  if (window.location.hash) {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  setupEventListeners();

  if (authToken) {
    // Show dashboard immediately - no flash of login screen!
    showApp();
    // Validate session in background
    verifySession();
  } else {
    showLogin();
  }
});

function setupEventListeners() {
  // Login form
  if (loginForm) {
    loginForm.addEventListener('submit', handleLogin);
  }

  // Logout
  if (logoutBtn) {
    logoutBtn.addEventListener('click', handleLogout);
  }

  // Tab navigation
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
      const tab = item.getAttribute('data-tab');
      switchTab(tab);
    });
  });

  // Mobile menu toggle & drawer controls
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const sidebar = document.querySelector('.sidebar');
  const sidebarCloseBtn = document.getElementById('sidebarCloseBtn');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop');

  const openMobileSidebar = () => {
    if (sidebar) sidebar.classList.add('open');
    if (sidebarBackdrop) sidebarBackdrop.classList.add('open');
    document.body.style.overflow = 'hidden';
  };

  const closeMobileSidebar = () => {
    if (sidebar) sidebar.classList.remove('open');
    if (sidebarBackdrop) sidebarBackdrop.classList.remove('open');
    document.body.style.overflow = '';
  };

  if (mobileMenuBtn) {
    mobileMenuBtn.addEventListener('click', () => {
      if (sidebar && sidebar.classList.contains('open')) {
        closeMobileSidebar();
      } else {
        openMobileSidebar();
      }
    });
  }

  if (sidebarCloseBtn) {
    sidebarCloseBtn.addEventListener('click', closeMobileSidebar);
  }

  if (sidebarBackdrop) {
    sidebarBackdrop.addEventListener('click', closeMobileSidebar);
  }

  // Product Search & Filter
  const prodSearch = document.getElementById('productSearchInput');
  const prodFilter = document.getElementById('productCategoryFilter');
  if (prodSearch) {
    const debouncedProdLoad = debounce(loadProducts, 250);
    prodSearch.addEventListener('input', () => {
      if (typeof paginationState !== 'undefined' && paginationState.products) {
        paginationState.products.page = 1;
      }
      const clearBtn = document.getElementById('clearProductSearchBtn');
      if (clearBtn) clearBtn.style.display = prodSearch.value.trim() ? 'flex' : 'none';
      debouncedProdLoad();
    });
    prodSearch.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        clearProductSearch();
      }
    });
  }
  if (prodFilter) {
    prodFilter.addEventListener('change', () => {
      if (typeof paginationState !== 'undefined' && paginationState.products) {
        paginationState.products.page = 1;
      }
      loadProducts();
    });
    setupModernSelect(prodFilter);
  }
  initAllModernSelects();

  // Product Modals
  document.getElementById('openAddProductModalBtn')?.addEventListener('click', () => openProductModal());
  document.getElementById('productForm')?.addEventListener('submit', handleSaveProduct);
  document.getElementById('prodFormMainCategory')?.addEventListener('change', handleProductMainCategoryChange);
  document.getElementById('prodImagesFileInput')?.addEventListener('change', handleProductImageFilesUpload);
  const prodModalEl = document.getElementById('productModal');
  if (prodModalEl) {
    prodModalEl.addEventListener('click', (e) => {
      if (e.target === prodModalEl) closeProductModal();
    });
  }

  // Category Modals
  document.getElementById('openAddCategoryModalBtn')?.addEventListener('click', () => openCategoryModal());
  document.getElementById('categoryForm')?.addEventListener('submit', handleSaveCategory);
  document.getElementById('addSubCatBtn')?.addEventListener('click', addModalSubcategory);
  document.getElementById('subCategoryForm')?.addEventListener('submit', handleSaveSubCategory);

  // Brand Modals & Form
  document.getElementById('openAddBrandModalBtn')?.addEventListener('click', () => openBrandModal());
  document.getElementById('brandForm')?.addEventListener('submit', handleSaveBrand);

  const brandSearch = document.getElementById('brandSearchInput');
  if (brandSearch) {
    brandSearch.addEventListener('input', debounce(filterBrands, 250));
  }

  const brandNameInput = document.getElementById('brandFormName');
  const brandSlugInput = document.getElementById('brandFormSlug');
  if (brandNameInput && brandSlugInput) {
    brandNameInput.addEventListener('input', () => {
      if (!document.getElementById('brandFormId').value) {
        brandSlugInput.value = slugify(brandNameInput.value);
      }
    });
  }

  const brandModal = document.getElementById('brandModal');
  if (brandModal) {
    brandModal.addEventListener('click', (e) => {
      if (e.target === brandModal) closeBrandModal();
    });
  }

  // Subcategories Popup Modal backdrop close
  const subcatModal = document.getElementById('subcategoriesPopupModal');
  if (subcatModal) {
    subcatModal.addEventListener('click', (e) => {
      if (e.target === subcatModal) closeSubcategoriesPopup();
    });
  }

  // Subcategory Edit/Add Modal backdrop close
  const subCatSingleModal = document.getElementById('subCategoryModal');
  if (subCatSingleModal) {
    subCatSingleModal.addEventListener('click', (e) => {
      if (e.target === subCatSingleModal) closeSubCategoryModal();
    });
  }

  // Auto-slug generator for Category Form
  const catNameInput = document.getElementById('catFormName');
  const catSlugInput = document.getElementById('catFormSlug');
  if (catNameInput && catSlugInput) {
    catNameInput.addEventListener('input', () => {
      if (!document.getElementById('catFormId').value) {
        catSlugInput.value = slugify(catNameInput.value);
      }
    });
  }

  // Auto-slug generator & Enter key for Modal Subcategory inputs
  const subNameInput = document.getElementById('subCatInputName');
  const subSlugInput = document.getElementById('subCatInputSlug');
  if (subNameInput && subSlugInput) {
    subNameInput.addEventListener('input', () => {
      subSlugInput.value = slugify(subNameInput.value);
    });
    subNameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addModalSubcategory();
      }
    });
    subSlugInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addModalSubcategory();
      }
    });
  }

  // Auto-slug generator for Single Subcategory Modal
  const singleSubName = document.getElementById('singleSubCatName');
  const singleSubSlug = document.getElementById('singleSubCatSlug');
  if (singleSubName && singleSubSlug) {
    singleSubName.addEventListener('input', () => {
      if (!document.getElementById('singleSubCatId').value) {
        singleSubSlug.value = slugify(singleSubName.value);
      }
    });
  }

  // Auto-slug generator for Subcategories Popup Modal
  const popupSubName = document.getElementById('popupSubcatName');
  const popupSubSlug = document.getElementById('popupSubcatSlug');
  if (popupSubName && popupSubSlug) {
    popupSubName.addEventListener('input', () => {
      popupSubSlug.value = slugify(popupSubName.value);
    });
  }
}

// Check stored session
async function verifySession() {
  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    if (res.status === 401 || res.status === 403) {
      handleLogout();
      return;
    }
    const data = await res.json();
    if (data.success && data.user) {
      currentAdmin = data.user;
      localStorage.setItem('superlight_admin_user', JSON.stringify(currentAdmin));
      renderAdminProfile();
    } else {
      handleLogout();
    }
  } catch (err) {
    console.error('Session verify error:', err);
  }
}

// Login Handler
async function handleLogin(e) {
  e.preventDefault();
  loginAlert.style.display = 'none';

  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const submitBtn = document.getElementById('loginSubmitBtn');

  submitBtn.disabled = true;
  submitBtn.innerText = 'Verifying...';

  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();

    if (data.success && data.token) {
      authToken = data.token;
      currentAdmin = data.user;
      localStorage.setItem('superlight_admin_token', authToken);
      localStorage.setItem('superlight_admin_user', JSON.stringify(currentAdmin));
      document.documentElement.classList.add('auth-verified');
      showToast(`Welcome back, ${currentAdmin.name}!`, 'success');
      showApp();
    } else {
      loginAlert.innerText = data.message || 'Invalid email or password.';
      loginAlert.style.display = 'block';
    }
  } catch (err) {
    loginAlert.innerText = 'Failed to connect to the backend server.';
    loginAlert.style.display = 'block';
  } finally {
    submitBtn.disabled = false;
    submitBtn.innerHTML = `<span>Sign In to Dashboard</span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"></polyline></svg>`;
  }
}

function handleLogout() {
  authToken = null;
  currentAdmin = null;
  localStorage.removeItem('superlight_admin_token');
  localStorage.removeItem('superlight_admin_user');
  localStorage.removeItem('superlight_admin_tab');
  document.documentElement.classList.remove('auth-verified');
  const adminName = document.getElementById('adminName');
  const adminEmail = document.getElementById('adminEmail');
  const adminAvatar = document.getElementById('adminAvatar');
  if (adminName) adminName.innerText = '';
  if (adminEmail) adminEmail.innerText = '';
  if (adminAvatar) adminAvatar.innerText = '--';
  showLogin();
  showToast('Logged out successfully.', 'info');
}

function showLogin() {
  document.documentElement.classList.remove('auth-verified');
  loginScreen.style.display = 'flex';
  adminApp.style.display = 'none';
}

function renderAdminProfile() {
  if (currentAdmin) {
    const adminName = document.getElementById('adminName');
    const adminEmail = document.getElementById('adminEmail');
    const adminAvatar = document.getElementById('adminAvatar');
    if (adminName) adminName.innerText = currentAdmin.name || 'Admin';
    if (adminEmail) adminEmail.innerText = currentAdmin.email || '';
    if (adminAvatar) {
      const parts = (currentAdmin.name || 'Admin').trim().split(/\s+/);
      const initials = parts.length > 1
        ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
        : parts[0].substring(0, 2).toUpperCase();
      adminAvatar.innerText = initials || 'A';
    }
  }
}

function showApp() {
  document.documentElement.classList.add('auth-verified');
  loginScreen.style.display = 'none';
  adminApp.style.display = 'flex';

  renderAdminProfile();

  // Load initial datasets
  loadCategories();
  loadBrands();
  loadDashboardStats();

  const savedTab = localStorage.getItem('superlight_admin_tab') || 'dashboard';
  switchTab(savedTab);
}


// Switch navigation tabs
function switchTab(tabId) {
  const validTabs = ['dashboard', 'products', 'categories', 'brands', 'orders', 'users', 'inquiries', 'banners', 'contact-details'];
  if (!validTabs.includes(tabId)) tabId = 'dashboard';
  localStorage.setItem('superlight_admin_tab', tabId);

  // Clean URL to ensure no # hash appears in address bar
  if (window.location.hash) {
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  // Update sidebar active
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', item.getAttribute('data-tab') === tabId);
  });

  // Update pane
  document.querySelectorAll('.tab-pane').forEach(pane => {
    pane.classList.remove('active');
  });

  const activePane = document.getElementById(`tab-${tabId}`);
  if (activePane) activePane.classList.add('active');

  // Auto-close mobile sidebar if open and scroll to top
  const sidebar = document.querySelector('.sidebar');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop');
  if (sidebar && sidebar.classList.contains('open')) {
    sidebar.classList.remove('open');
    if (sidebarBackdrop) sidebarBackdrop.classList.remove('open');
    document.body.style.overflow = '';
  }
  const contentScroll = document.querySelector('.content-scroll');
  if (contentScroll) contentScroll.scrollTo({ top: 0, behavior: 'smooth' });

  // Update Page Title
  const titles = {
    dashboard: 'Dashboard Overview',
    products: 'Products Catalog',
    categories: 'Product Categories',
    brands: 'Brand Partners & Manufacturers',
    orders: 'Customer Orders',
    users: 'Registered Users',
    inquiries: 'Inquiries & Leads',
    banners: 'Home Page Banner Slider',
    'contact-details': 'Our Contact Details'
  };
  pageTitle.innerText = titles[tabId] || 'Dashboard';

  // Load data for selected tab
  if (tabId === 'dashboard') loadDashboardStats();
  if (tabId === 'products') loadProducts();
  if (tabId === 'categories') loadCategories();
  if (tabId === 'brands') loadBrands();
  if (tabId === 'orders') loadOrders();
  if (tabId === 'users') loadUsers();
  if (tabId === 'inquiries') loadInquiries();
  if (tabId === 'banners') loadBanners();
  if (tabId === 'contact-details') loadContactDetails();

  // Close mobile sidebar if open
  document.querySelector('.sidebar')?.classList.remove('open');
}

/* ==========================================================================
   TAB 1: DASHBOARD
   ========================================================================== */
async function loadDashboardStats() {
  try {
    const res = await fetch(`${API_BASE}/stats`, {
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    const data = await res.json();
    if (!data.success) return;

    const { stats } = data;
    document.getElementById('statTotalProducts').innerText = stats.totalProducts;
    document.getElementById('statTotalOrders').innerText = stats.totalOrders;
    document.getElementById('statTotalRevenue').innerText = `AED ${stats.totalRevenue.toLocaleString()}`;
    document.getElementById('statUnreadInquiries').innerText = stats.unreadInquiries;

    if (document.getElementById('statTotalUsers') && stats.totalUsers !== undefined) {
      document.getElementById('statTotalUsers').innerText = stats.totalUsers;
    }
    const usersBadge = document.getElementById('usersCountBadge');
    if (usersBadge && stats.totalUsers !== undefined) {
      usersBadge.innerText = stats.totalUsers;
      usersBadge.style.display = stats.totalUsers > 0 ? 'inline-block' : 'none';
    }

    const unreadBadge = document.getElementById('unreadBadge');
    if (unreadBadge) {
      unreadBadge.innerText = stats.unreadInquiries;
      unreadBadge.style.display = stats.unreadInquiries > 0 ? 'inline-block' : 'none';
    }

    // Populate Recent Orders Table
    const ordersTbody = document.getElementById('dashboardOrdersTable');
    if (ordersTbody) {
      if (stats.recentOrders.length === 0) {
        ordersTbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted">No orders recorded yet.</td></tr>`;
      } else {
        ordersTbody.innerHTML = stats.recentOrders.map(ord => {
          const displayStatus = ord.status === 'Completed' ? 'Delivered' : (ord.status || 'Pending');
          return `
          <tr>
            <td><strong>${ord.order_number}</strong></td>
            <td>${escapeHtml(ord.customer_name || 'Customer')}</td>
            <td><strong>AED ${Number(ord.total_amount || 0).toFixed(2)}</strong></td>
            <td><span class="status-chip ${displayStatus.toLowerCase()}">${displayStatus}</span></td>
            <td>${ord.created_at ? new Date(ord.created_at).toLocaleDateString() : 'N/A'}</td>
          </tr>
        `;
        }).join('');
      }
    }

    // Category Breakdown list (Main categories only)
    const catList = document.getElementById('categoryBreakdownList');
    if (catList && stats.categoryBreakdown) {
      const mainCategories = stats.categoryBreakdown.filter(item => !item.parent_id);
      if (mainCategories.length === 0) {
        catList.innerHTML = `<div class="text-muted text-center" style="padding: 24px; font-size: 13px;">No categories created yet.</div>`;
      } else {
        catList.innerHTML = mainCategories.map(item => `
          <div class="category-breakdown-item">
            <span class="cat-name-wrap">${escapeHtml(item.name)}</span>
            <span class="cat-count-badge">${item.product_count} product${item.product_count === 1 ? '' : 's'}</span>
          </div>
        `).join('');
      }
    }

  } catch (err) {
    console.error('Error loading stats:', err);
  }
}

/* ==========================================================================
   UNIVERSAL TABLE PAGINATION CONTROLLER
   ========================================================================== */
const paginationState = {
  products:   { page: 1, pageSize: 10, total: 0 },
  categories: { page: 1, pageSize: 10, total: 0 },
  brands:     { page: 1, pageSize: 10, total: 0 },
  orders:     { page: 1, pageSize: 10, total: 0 },
  users:      { page: 1, pageSize: 10, total: 0 },
  inquiries:  { page: 1, pageSize: 10, total: 0 }
};

function paginateArray(array, section) {
  if (!paginationState[section]) {
    paginationState[section] = { page: 1, pageSize: 10, total: 0 };
  }
  const state = paginationState[section];
  state.total = Array.isArray(array) ? array.length : 0;
  const maxPage = Math.max(1, Math.ceil(state.total / state.pageSize));
  if (state.page > maxPage) state.page = maxPage;
  if (state.page < 1) state.page = 1;
  const start = (state.page - 1) * state.pageSize;
  const end = start + state.pageSize;
  return Array.isArray(array) ? array.slice(start, end) : [];
}

function generatePageNumbers(current, total) {
  if (total <= 7) {
    const list = [];
    for (let i = 1; i <= total; i++) list.push(i);
    return list;
  }
  const pages = [];
  pages.push(1);
  if (current > 3) {
    pages.push('...');
  }
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let i = start; i <= end; i++) {
    pages.push(i);
  }
  if (current < total - 2) {
    pages.push('...');
  }
  pages.push(total);
  return pages;
}

function renderPaginationFooter(section, totalItems) {
  const container = document.getElementById(`pagination-${section}`);
  if (!container) return;

  if (!paginationState[section]) {
    paginationState[section] = { page: 1, pageSize: 10, total: totalItems };
  }
  const state = paginationState[section];
  state.total = totalItems;

  if (totalItems <= 0) {
    container.innerHTML = '';
    return;
  }

  const { page, pageSize } = state;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const startItem = (page - 1) * pageSize + 1;
  const endItem = Math.min(page * pageSize, totalItems);

  let buttonsHtml = '';

  // Previous button
  buttonsHtml += `
    <button type="button" class="pagination-btn nav-btn" 
      ${page <= 1 ? 'disabled' : ''} 
      onclick="goToSectionPage('${section}', ${page - 1})" 
      title="Previous page">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"></polyline></svg>
      <span>Prev</span>
    </button>
  `;

  // Numeric page buttons
  const pages = generatePageNumbers(page, totalPages);
  pages.forEach(p => {
    if (p === '...') {
      buttonsHtml += `<span class="pagination-ellipsis">&hellip;</span>`;
    } else {
      const isActive = p === page;
      buttonsHtml += `
        <button type="button" class="pagination-btn ${isActive ? 'active' : ''}" 
          onclick="goToSectionPage('${section}', ${p})"
          title="Page ${p}">
          ${p}
        </button>
      `;
    }
  });

  // Next button
  buttonsHtml += `
    <button type="button" class="pagination-btn nav-btn" 
      ${page >= totalPages ? 'disabled' : ''} 
      onclick="goToSectionPage('${section}', ${page + 1})" 
      title="Next page">
      <span>Next</span>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"></polyline></svg>
    </button>
  `;

  container.innerHTML = `
    <div class="table-pagination-footer">
      <div class="pagination-left">
        <div class="pagination-info">
          Showing <strong>${startItem}–${endItem}</strong> of <strong>${totalItems}</strong> entries
        </div>
        <div class="pagination-size-wrap">
          <span>Show</span>
          <select class="pagination-size-select" onchange="changeSectionPageSize('${section}', this.value)" aria-label="Rows per page">
            <option value="10" ${pageSize === 10 ? 'selected' : ''}>10</option>
            <option value="25" ${pageSize === 25 ? 'selected' : ''}>25</option>
            <option value="50" ${pageSize === 50 ? 'selected' : ''}>50</option>
            <option value="100" ${pageSize === 100 ? 'selected' : ''}>100</option>
          </select>
          <span>per page</span>
        </div>
      </div>
      <div class="pagination-buttons">
        ${buttonsHtml}
      </div>
    </div>
  `;
}

function goToSectionPage(section, newPage) {
  if (!paginationState[section]) return;
  const state = paginationState[section];
  const totalPages = Math.max(1, Math.ceil(state.total / state.pageSize));
  if (newPage < 1) newPage = 1;
  if (newPage > totalPages) newPage = totalPages;
  state.page = newPage;
  refreshSectionTable(section);
}

function changeSectionPageSize(section, newSize) {
  if (!paginationState[section]) return;
  paginationState[section].pageSize = parseInt(newSize, 10) || 10;
  paginationState[section].page = 1;
  refreshSectionTable(section);
}

function refreshSectionTable(section) {
  switch (section) {
    case 'products':
      renderProductsTable();
      break;
    case 'categories':
      filterCategories(false);
      break;
    case 'brands':
      filterBrands(false);
      break;
    case 'orders':
      filterOrders(false);
      break;
    case 'users':
      filterUsers(false);
      break;
    case 'inquiries':
      filterInquiries(false);
      break;
  }
}

/* ==========================================================================
   TAB 2: PRODUCTS
   ========================================================================== */
async function loadProducts() {
  const tbody = document.getElementById('productsTableBody');
  const searchInput = document.getElementById('productSearchInput');
  const search = searchInput?.value.trim() || '';
  const catId = document.getElementById('productCategoryFilter')?.value || '';
  const countSummaryEl = document.getElementById('productCountSummary');
  const clearBtn = document.getElementById('clearProductSearchBtn');

  if (clearBtn) {
    clearBtn.style.display = search ? 'flex' : 'none';
  }

  try {
    let url = `${API_BASE}/products?_t=${Date.now()}&`;
    if (search) url += `search=${encodeURIComponent(search)}&`;
    if (catId) url += `category_id=${catId}&`;

    const res = await fetch(url, { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } });
    const data = await res.json();

    if (data.success) {
      allProducts = data.products || [];

      if (countSummaryEl) {
        if (search) {
          countSummaryEl.innerText = `${allProducts.length} result${allProducts.length === 1 ? '' : 's'} for "${search}"`;
        } else if (catId) {
          countSummaryEl.innerText = `${allProducts.length} product${allProducts.length === 1 ? '' : 's'} in category`;
        } else {
          countSummaryEl.innerText = `${allProducts.length} total product${allProducts.length === 1 ? '' : 's'}`;
        }
      }

      renderProductsTable();
    }
  } catch (err) {
    console.error('Error loading products:', err);
    if (tbody) tbody.innerHTML = `<tr><td colspan="6" class="text-center" style="color:#ef4444; padding:32px;">Failed to load products.</td></tr>`;
    renderPaginationFooter('products', 0);
  }
}

function renderProductsTable() {
  const tbody = document.getElementById('productsTableBody');
  if (!tbody) return;

  const searchInput = document.getElementById('productSearchInput');
  const search = searchInput?.value.trim() || '';

  if (allProducts.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="text-center text-muted" style="padding: 40px 20px;">
          <div style="font-size: 15px; font-weight: 600; color: var(--text-heading); margin-bottom: 6px;">No products found</div>
          <p style="margin: 0 0 16px; font-size: 13px;">No products matched "${escapeHtml(search || 'selected category')}". Try searching by product name, price (e.g. 50, 480), brand, or category.</p>
          ${search ? '<button class="btn btn-sm btn-outline" onclick="clearProductSearch()">Clear Search</button>' : ''}
        </td>
      </tr>
    `;
    renderPaginationFooter('products', 0);
    return;
  }

  const pageItems = paginateArray(allProducts, 'products');

  tbody.innerHTML = pageItems.map(p => `
    <tr>
      <td style="text-align:center; vertical-align:middle;">
        <img src="${escapeHtml(p.image || '/prod_downlight_1791451418016.png')}" class="table-thumb" alt="${escapeHtml(p.name)}" onerror="this.onerror=null; this.src='/prod_downlight_1791451418016.png';" />
      </td>
      <td style="vertical-align:middle;">
        <div class="product-title-wrap">
          <div class="product-title-name">${escapeHtml(p.name)}</div>
          <div class="product-badges-row">
            ${p.is_featured ? '<span class="status-chip completed" style="font-size:10px; padding:2px 7px;">Featured</span>' : ''}
            ${p.is_bestseller ? '<span class="status-chip" style="font-size:10px; padding:2px 7px; background:#fff7ed; color:#ea580c; border:1px solid #fed7aa;">Best Seller</span>' : ''}
            ${p.wattage ? `<span class="status-chip" style="font-size:10px; padding:2px 7px; background:#f1f5f9; color:#475569; border:1px solid #e2e8f0;">${escapeHtml(p.wattage)}</span>` : ''}
          </div>
        </div>
      </td>
      <td style="vertical-align:middle;">
        <span class="product-brand-chip">${escapeHtml(p.brand || '—')}</span>
      </td>
      <td style="vertical-align:middle;">
        <div class="product-cat-name">${escapeHtml(p.category_name || 'Uncategorized')}</div>
        ${p.subcategory_name ? `<div class="product-subcat-name">↳ ${escapeHtml(p.subcategory_name)}</div>` : ''}
      </td>
      <td style="vertical-align:middle;">
        <div class="product-price-cell">
          <div class="product-price-current">AED ${(typeof p.price === 'number' ? p.price : parseFloat(p.price || 0)).toFixed(2)}</div>
          ${p.old_price ? `<div class="product-price-old">AED ${parseFloat(p.old_price).toFixed(2)}</div>` : ''}
        </div>
      </td>
      <td style="text-align:right; vertical-align:middle; white-space:nowrap;">
        <button class="btn-icon" title="Edit Product" onclick="openProductModal(${p.id})">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
        </button>
        <button class="btn-icon delete" title="Delete Product" onclick="deleteProduct(${p.id})">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
        </button>
      </td>
    </tr>
  `).join('');

  renderPaginationFooter('products', allProducts.length);
}

function clearProductSearch() {
  if (typeof paginationState !== 'undefined' && paginationState.products) {
    paginationState.products.page = 1;
  }
  const input = document.getElementById('productSearchInput');
  if (input) {
    input.value = '';
    input.focus();
  }
  const clearBtn = document.getElementById('clearProductSearchBtn');
  if (clearBtn) clearBtn.style.display = 'none';
  loadProducts();
}

// Global state for product modal images (up to 4 pictures)
let currentProductImages = [];

/**
 * Fast client-side image compressor.
 * Automatically resizes giant camera photos to max 1400px and web-optimized format in 30ms,
 * reducing payload from 10MB to ~150-250KB before uploading over network!
 */
async function fastCompressImage(file, maxDimension = 1400, quality = 0.85) {
  if (!file || !file.type || !file.type.startsWith('image/') || file.type.includes('svg')) {
    return file;
  }
  // If already under 150KB, upload as is
  if (file.size <= 150 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        // Try webp first; fallback to jpeg
        canvas.toBlob((blob) => {
          if (blob && blob.size < file.size) {
            const newName = file.name.replace(/\.[^.]+$/, '.webp');
            resolve(new File([blob], newName, { type: 'image/webp' }));
          } else {
            canvas.toBlob((jpgBlob) => {
              if (jpgBlob && jpgBlob.size < file.size) {
                const newName = file.name.replace(/\.[^.]+$/, '.jpg');
                resolve(new File([jpgBlob], newName, { type: 'image/jpeg' }));
              } else {
                resolve(file);
              }
            }, 'image/jpeg', quality);
          }
        }, 'image/webp', quality);
      };
      img.onerror = () => resolve(file);
      img.src = e.target.result;
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

function renderProductImagesGrid() {
  const container = document.getElementById('prodImagesGrid');
  if (!container) return;

  let html = '';
  for (let i = 0; i < 4; i++) {
    const item = currentProductImages[i];
    if (item) {
      const isUploading = typeof item === 'object' && item.isUploading;
      const url = typeof item === 'string' ? item : (item.previewUrl || '');

      html += `
        <div class="prod-image-slot has-image ${isUploading ? 'is-uploading' : ''}">
          <img src="${escapeHtml(url)}" class="prod-image-slot-thumb" alt="Product image ${i+1}" onerror="this.onerror=null; this.src='/prod_downlight_1791451418016.png';" />
          <span class="prod-slot-badge ${i === 0 ? 'primary' : ''}">${isUploading ? 'Uploading...' : (i === 0 ? 'Cover Image' : `Photo ${i+1}`)}</span>
          ${isUploading ? `
            <div class="prod-slot-upload-spinner" title="Uploading picture...">
              <div class="slot-spinner"></div>
            </div>
          ` : `
            <button type="button" class="prod-slot-delete-btn" onclick="removeProductImage(${i})" title="Remove image">&times;</button>
          `}
        </div>
      `;
    } else {
      html += `
        <div class="prod-image-slot empty-slot" onclick="triggerProductImageUpload(${i})" title="Click to upload picture for Slot ${i+1}">
          <svg class="prod-slot-upload-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
          <span class="prod-slot-upload-text">+ Add Picture</span>
          <span style="font-size: 10.5px; color: var(--text-muted); margin-top: 2px;">Slot ${i+1} of 4</span>
        </div>
      `;
    }
  }
  container.innerHTML = html;
}

window.triggerProductImageUpload = function(slotIndex) {
  const fileInput = document.getElementById('prodImagesFileInput');
  if (fileInput) {
    fileInput.value = '';
    fileInput.click();
  }
};

window.removeProductImage = function(index) {
  const item = currentProductImages[index];
  if (item && typeof item === 'object' && item.previewUrl) {
    try { URL.revokeObjectURL(item.previewUrl); } catch (e) {}
  }
  currentProductImages.splice(index, 1);
  renderProductImagesGrid();
};

async function handleProductImageFilesUpload(e) {
  const files = Array.from(e.target.files || []);
  if (files.length === 0) return;

  const availableSlots = 4 - currentProductImages.length;
  if (availableSlots <= 0) {
    showToast('Maximum 4 pictures allowed per product.', 'error');
    return;
  }

  const uploadFiles = files.slice(0, availableSlots);
  if (files.length > availableSlots) {
    showToast(`Only ${availableSlots} more image(s) can be added (max 4).`, 'info');
  }

  // 1. Immediately create local instant preview items in the slots (Zero perceived delay)
  const tempItems = uploadFiles.map(file => ({
    isUploading: true,
    previewUrl: URL.createObjectURL(file),
    file
  }));
  currentProductImages.push(...tempItems);
  renderProductImagesGrid();

  const uploadBtn = document.getElementById('prodUploadTriggerBtn');
  if (uploadBtn) uploadBtn.disabled = true;

  try {
    // 2. Fast compress images client-side in parallel (~30ms)
    const compressedFiles = await Promise.all(uploadFiles.map(f => fastCompressImage(f)));

    const formData = new FormData();
    compressedFiles.forEach(file => {
      formData.append('images', file);
    });

    const res = await fetch(`${API_BASE}/upload`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${authToken}`
      },
      body: formData
    });
    const data = await res.json();
    if (data.success) {
      const urls = data.urls || (data.imageUrl ? [data.imageUrl] : []);
      // Replace the temp items with final server URLs
      tempItems.forEach((tempItem, idx) => {
        try { URL.revokeObjectURL(tempItem.previewUrl); } catch (e) {}
        const serverUrl = urls[idx] || urls[0];
        const targetIndex = currentProductImages.indexOf(tempItem);
        if (targetIndex !== -1 && serverUrl) {
          currentProductImages[targetIndex] = serverUrl;
        }
      });
      renderProductImagesGrid();
      showToast(`${urls.length} picture(s) uploaded!`, 'success');
    } else {
      // Revert temp items
      tempItems.forEach(tempItem => {
        try { URL.revokeObjectURL(tempItem.previewUrl); } catch (e) {}
        const idx = currentProductImages.indexOf(tempItem);
        if (idx !== -1) currentProductImages.splice(idx, 1);
      });
      renderProductImagesGrid();
      showToast(data.message || 'Image upload failed.', 'error');
    }
  } catch (err) {
    tempItems.forEach(tempItem => {
      try { URL.revokeObjectURL(tempItem.previewUrl); } catch (e) {}
      const idx = currentProductImages.indexOf(tempItem);
      if (idx !== -1) currentProductImages.splice(idx, 1);
    });
    renderProductImagesGrid();
    showToast('Error uploading images to server.', 'error');
  } finally {
    if (uploadBtn) uploadBtn.disabled = false;
    e.target.value = '';
  }
}

/* ==========================================================================
   MODERN CUSTOM DROPDOWN COMPONENT (All Admin Selects)
   ========================================================================== */

function setupModernSelect(selectEl) {
  if (!selectEl || selectEl.tagName !== 'SELECT') return null;

  // If already wrapped or existing, return and sync
  let wrapper = selectEl.nextElementSibling;
  if (wrapper && wrapper.classList.contains('modern-select-box')) {
    syncModernSelect(selectEl);
    return wrapper;
  }

  // Hide the native select visually while keeping it accessible in the DOM
  selectEl.classList.add('modern-select-native');
  selectEl.tabIndex = -1;
  // Remove native required attribute to prevent browser tooltip collision with custom select
  if (selectEl.hasAttribute('required')) {
    selectEl.setAttribute('data-was-required', 'true');
    selectEl.removeAttribute('required');
  }

  wrapper = document.createElement('div');
  wrapper.className = 'modern-select-box';
  wrapper.setAttribute('data-target-id', selectEl.id || '');

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'modern-select-trigger';
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');

  const label = document.createElement('span');
  label.className = 'modern-select-label';

  const chevron = document.createElement('span');
  chevron.className = 'modern-select-chevron';
  chevron.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="6 9 12 15 18 9"></polyline></svg>`;

  trigger.appendChild(label);
  trigger.appendChild(chevron);

  const menu = document.createElement('div');
  menu.className = 'modern-select-menu';
  menu.setAttribute('role', 'listbox');

  wrapper.appendChild(trigger);
  wrapper.appendChild(menu);

  // Place immediately after native select
  selectEl.parentNode.insertBefore(wrapper, selectEl.nextSibling);

  // Toggle dropdown on trigger click
  trigger.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (selectEl.disabled) return;

    const isOpen = wrapper.classList.contains('is-open');
    closeAllModernSelects();
    if (!isOpen) {
      wrapper.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
    }
  });

  // Keep synced if native select changes programmatically
  selectEl.addEventListener('change', () => {
    syncModernSelect(selectEl);
  });

  syncModernSelect(selectEl);
  return wrapper;
}

function syncModernSelect(selectEl) {
  if (!selectEl) return;
  let wrapper = selectEl.nextElementSibling;
  if (!wrapper || !wrapper.classList.contains('modern-select-box')) {
    setupModernSelect(selectEl);
    return;
  }

  const trigger = wrapper.querySelector('.modern-select-trigger');
  const label = wrapper.querySelector('.modern-select-label');
  const menu = wrapper.querySelector('.modern-select-menu');
  if (!trigger || !label || !menu) return;

  // Handle disabled state
  if (selectEl.disabled) {
    wrapper.classList.add('is-disabled');
    trigger.disabled = true;
  } else {
    wrapper.classList.remove('is-disabled');
    trigger.disabled = false;
  }

  // Populate options from native select
  const options = Array.from(selectEl.options);
  const curVal = selectEl.value;
  const selectedOption = selectEl.selectedOptions[0] || options.find(o => o.value === curVal) || options[0];

  const labelText = selectedOption ? selectedOption.textContent.trim() : (selectEl.getAttribute('placeholder') || 'Select option');
  label.textContent = labelText;

  if (!selectedOption || !selectedOption.value) {
    label.classList.add('is-placeholder');
  } else {
    label.classList.remove('is-placeholder');
  }

  menu.innerHTML = '';
  options.forEach((opt, idx) => {
    const item = document.createElement('div');
    item.className = 'modern-select-item';
    item.setAttribute('role', 'option');
    item.setAttribute('data-value', opt.value);

    const isSelected = (opt.value === curVal) || (curVal === '' && idx === 0 && !opt.value);
    if (isSelected) {
      item.classList.add('is-selected');
      item.setAttribute('aria-selected', 'true');
    }

    const itemText = document.createElement('span');
    itemText.className = 'modern-select-item-text';
    itemText.textContent = opt.textContent;
    item.appendChild(itemText);

    if (opt.value) {
      const checkIcon = document.createElement('span');
      checkIcon.className = 'modern-select-check';
      checkIcon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
      item.appendChild(checkIcon);
    }

    item.addEventListener('click', (e) => {
      e.stopPropagation();
      const prevVal = selectEl.value;
      selectEl.value = opt.value;
      wrapper.classList.remove('is-open');
      trigger.setAttribute('aria-expanded', 'false');

      if (prevVal !== opt.value) {
        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
      }
      syncModernSelect(selectEl);
    });

    menu.appendChild(item);
  });
}

function closeAllModernSelects() {
  document.querySelectorAll('.modern-select-box.is-open').forEach(box => {
    box.classList.remove('is-open');
    const trigger = box.querySelector('.modern-select-trigger');
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
  });
}

function initAllModernSelects() {
  document.querySelectorAll('select').forEach(setupModernSelect);
}

// Global click outside listener
document.addEventListener('click', (e) => {
  if (!e.target.closest('.modern-select-box')) {
    closeAllModernSelects();
  }
});

// Global Escape listener
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeAllModernSelects();
  }
});

// Form reset listener
document.addEventListener('reset', (e) => {
  setTimeout(() => {
    if (e.target && e.target.querySelectorAll) {
      e.target.querySelectorAll('select').forEach(syncModernSelect);
    }
  }, 10);
});

function updateProductBrandDropdown(selectedBrandName = '') {
  const brandSelect = document.getElementById('prodFormBrand');
  if (!brandSelect) return;

  let optHtml = '<option value="">Select Brand</option>';
  allBrands.forEach(b => {
    const isSelected = selectedBrandName && (selectedBrandName.toLowerCase() === b.name.toLowerCase());
    optHtml += `<option value="${escapeHtml(b.name)}" ${isSelected ? 'selected' : ''}>${escapeHtml(b.name)}</option>`;
  });
  brandSelect.innerHTML = optHtml;
  syncModernSelect(brandSelect);
}

function updateProductCategoryDropdowns(selectedMainCatId = null, selectedSubCatId = null) {
  const mainCatSelect = document.getElementById('prodFormMainCategory');
  if (!mainCatSelect) return;

  // Main categories (where parent_id is null/empty)
  const mainCategories = allCategories.filter(c => !c.parent_id);
  let mainHtml = '<option value="">Select Main Category</option>';
  mainCategories.forEach(c => {
    const isSelected = selectedMainCatId && (parseInt(selectedMainCatId) === c.id);
    mainHtml += `<option value="${c.id}" ${isSelected ? 'selected' : ''}>${escapeHtml(c.name)}</option>`;
  });
  mainCatSelect.innerHTML = mainHtml;
  syncModernSelect(mainCatSelect);

  // Populate subcategories for currently selected main category
  populateProductSubcategories(selectedMainCatId || mainCatSelect.value, selectedSubCatId);
}

function populateProductSubcategories(mainCatId, selectedSubCatId = null) {
  const subCatSelect = document.getElementById('prodFormSubCategory');
  if (!subCatSelect) return;

  if (!mainCatId) {
    subCatSelect.innerHTML = '<option value="">Select Sub Category (Optional)</option>';
    subCatSelect.disabled = true;
    syncModernSelect(subCatSelect);
    return;
  }

  const mainCat = allCategories.find(c => c.id === parseInt(mainCatId));
  const subcategories = mainCat?.subcategories || [];

  if (subcategories.length === 0) {
    subCatSelect.innerHTML = '<option value="">No subcategories available</option>';
    subCatSelect.disabled = true;
  } else {
    subCatSelect.disabled = false;
    let subHtml = '<option value="">Select Sub Category (Optional)</option>';
    subcategories.forEach(s => {
      const isSelected = selectedSubCatId && (parseInt(selectedSubCatId) === s.id);
      subHtml += `<option value="${s.id}" ${isSelected ? 'selected' : ''}>${escapeHtml(s.name)}</option>`;
    });
    subCatSelect.innerHTML = subHtml;
  }
  syncModernSelect(subCatSelect);
}

function handleProductMainCategoryChange() {
  const mainCatId = document.getElementById('prodFormMainCategory')?.value;
  populateProductSubcategories(mainCatId);
}

async function openProductModal(productId = null) {
  const modal = document.getElementById('productModal');
  const title = document.getElementById('productModalTitle');
  const form = document.getElementById('productForm');
  if (!modal || !form) return;
  form.reset();
  currentProductImages = [];

  // Ensure fresh brands and categories
  if (allBrands.length === 0) await loadBrands();
  if (allCategories.length === 0) await loadCategories();

  if (productId) {
    title.innerText = 'Edit Product';
    const prod = allProducts.find(p => p.id === productId);
    if (prod) {
      document.getElementById('prodFormId').value = prod.id;
      document.getElementById('prodFormName').value = prod.name || '';
      
      updateProductBrandDropdown(prod.brand);
      updateProductCategoryDropdowns(prod.category_id, prod.subcategory_id);

      document.getElementById('prodFormPrice').value = prod.price !== undefined ? prod.price : '';
      document.getElementById('prodFormOldPrice').value = prod.old_price || '';
      document.getElementById('prodFormWarranty').value = prod.warranty || '';
      document.getElementById('prodFormWattage').value = prod.wattage || '';
      document.getElementById('prodFormModel').value = prod.model || '';
      document.getElementById('prodFormDesc').value = prod.description || '';
      document.getElementById('prodFormFeatured').checked = prod.is_featured === 1;
      document.getElementById('prodFormBestseller').checked = prod.is_bestseller === 1;

      if (Array.isArray(prod.images) && prod.images.length > 0) {
        currentProductImages = [...prod.images.slice(0, 4)];
      } else if (prod.image) {
        currentProductImages = [prod.image];
      }
    }
  } else {
    title.innerText = 'Add New Product';
    document.getElementById('prodFormId').value = '';
    updateProductBrandDropdown();
    updateProductCategoryDropdowns();
    document.getElementById('prodFormBestseller').checked = false;
    document.getElementById('prodFormFeatured').checked = false;
  }

  renderProductImagesGrid();
  modal.style.display = 'flex';
  document.getElementById('prodFormName')?.focus();
}

function closeProductModal() {
  const modal = document.getElementById('productModal');
  if (modal) modal.style.display = 'none';
  currentProductImages = [];
  closeAllModernSelects();
}

async function handleSaveProduct(e) {
  e.preventDefault();
  const id = document.getElementById('prodFormId').value;
  const name = document.getElementById('prodFormName').value.trim();
  const brand = document.getElementById('prodFormBrand').value.trim();
  const mainCatVal = document.getElementById('prodFormMainCategory').value;
  const subCatVal = document.getElementById('prodFormSubCategory').value;
  const priceVal = document.getElementById('prodFormPrice').value;
  const oldPriceVal = document.getElementById('prodFormOldPrice').value;
  const warranty = document.getElementById('prodFormWarranty').value.trim();
  const wattage = document.getElementById('prodFormWattage').value.trim();
  const model = document.getElementById('prodFormModel').value.trim();
  const description = document.getElementById('prodFormDesc').value.trim();
  const is_featured = document.getElementById('prodFormFeatured').checked ? 1 : 0;
  const is_bestseller = document.getElementById('prodFormBestseller').checked ? 1 : 0;

  if (!name) {
    showToast('Product name is required.', 'error');
    document.getElementById('prodFormName')?.focus();
    return;
  }
  if (!mainCatVal) {
    showToast('Please select a main category.', 'error');
    const catTrigger = document.querySelector('[data-target-id="prodFormMainCategory"] .modern-select-trigger');
    if (catTrigger) {
      catTrigger.focus();
      catTrigger.classList.add('is-invalid');
      setTimeout(() => catTrigger.classList.remove('is-invalid'), 2500);
    }
    return;
  }
  if (priceVal === '' || isNaN(parseFloat(priceVal))) {
    showToast('Please enter a valid price.', 'error');
    return;
  }

  if (currentProductImages.some(img => typeof img === 'object' && img.isUploading)) {
    showToast('Please wait a moment for pictures to finish uploading.', 'info');
    return;
  }

  // Set primary and all images
  const cleanImages = currentProductImages
    .map(img => (typeof img === 'string' ? img : (img.previewUrl || '')).trim())
    .filter(Boolean);

  const primaryImage = cleanImages.length > 0 ? cleanImages[0] : '/prod_downlight_1791451418016.png';

  const payload = {
    name,
    brand,
    category_id: parseInt(mainCatVal),
    subcategory_id: subCatVal ? parseInt(subCatVal) : null,
    price: parseFloat(priceVal),
    old_price: oldPriceVal ? parseFloat(oldPriceVal) : null,
    warranty,
    wattage,
    model,
    images: cleanImages.length > 0 ? cleanImages : [primaryImage],
    image: primaryImage,
    description,
    is_featured,
    is_bestseller
  };

  const saveBtn = document.getElementById('saveProductBtn');
  if (saveBtn) saveBtn.disabled = true;

  try {
    const url = id ? `${API_BASE}/products/${id}` : `${API_BASE}/products`;
    const method = id ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();

    if (data.success) {
      showToast(id ? 'Product updated successfully.' : 'Product created successfully!', 'success');
      closeProductModal();
      loadProducts();
      loadDashboardStats();
    } else {
      showToast(data.message || 'Error saving product.', 'error');
    }
  } catch (err) {
    showToast('Failed to connect to backend server.', 'error');
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
}

async function deleteProduct(id) {
  const prod = allProducts.find(p => p.id === id);
  const prodName = prod ? ` "${prod.name}"` : '';
  const confirmed = await showDeleteConfirm({
    title: 'Delete Product',
    message: `Are you sure you want to permanently delete${prodName}? This action cannot be undone.`,
    confirmText: 'Delete'
  });
  if (!confirmed) return;

  try {
    const res = await fetch(`${API_BASE}/products/${id}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    const data = await res.json();
    if (data.success) {
      showToast('Product deleted.', 'success');
      loadProducts();
      loadDashboardStats();
    } else {
      showToast(data.message, 'error');
    }
  } catch (err) {
    showToast('Error deleting product.', 'error');
  }
}

/* ==========================================================================
   TAB 3: CATEGORIES & SUBCATEGORIES MANAGEMENT
   ========================================================================== */

function slugify(text) {
  return (text || '')
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w\-]+/g, '')
    .replace(/\-\-+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
}

let modalSubcategories = [];

function renderModalSubcategories() {
  const container = document.getElementById('subCategoriesList');
  const countBadge = document.getElementById('subcatCountBadge');
  if (!container) return;

  if (countBadge) {
    countBadge.innerText = `${modalSubcategories.length} added`;
  }

  if (modalSubcategories.length === 0) {
    container.innerHTML = `<span class="subcat-empty-msg">No subcategories added yet. Use the fields above to add one by one.</span>`;
    return;
  }

  container.innerHTML = modalSubcategories.map((sub, index) => `
    <div class="subcat-chip">
      <span class="subcat-chip-name">${escapeHtml(sub.name)}</span>
      <span class="subcat-chip-slug">/${escapeHtml(sub.slug)}</span>
      <button type="button" class="subcat-chip-remove" onclick="removeModalSubcategory(${index})" title="Remove subcategory">&times;</button>
    </div>
  `).join('');
}

function addModalSubcategory() {
  const nameInput = document.getElementById('subCatInputName');
  const slugInput = document.getElementById('subCatInputSlug');
  if (!nameInput || !slugInput) return;

  const name = nameInput.value.trim();
  let slug = slugInput.value.trim();

  if (!name) {
    showToast('Please type a subcategory name.', 'error');
    nameInput.focus();
    return;
  }

  if (!slug) slug = slugify(name);
  let finalSlug = slug;
  let counter = 1;
  while (modalSubcategories.some(s => s.slug.toLowerCase() === finalSlug.toLowerCase())) {
    finalSlug = `${slug}-${counter++}`;
  }

  modalSubcategories.push({ name, slug: finalSlug });
  nameInput.value = '';
  if (slugInput) slugInput.value = '';
  renderModalSubcategories();
  nameInput.focus();
}

window.removeModalSubcategory = function(index) {
  modalSubcategories.splice(index, 1);
  renderModalSubcategories();
};

async function loadCategories() {
  const tbody = document.getElementById('categoriesTableBody');
  const filterSelect = document.getElementById('productCategoryFilter');

  try {
    const res = await fetch(`${API_BASE}/categories?_t=${Date.now()}`, { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } });
    const data = await res.json();
    if (data.success) {
      allCategories = data.categories || [];

      // Update product filter dropdown (main categories only)
      if (filterSelect) {
        const curVal = filterSelect.value;
        let optionsHtml = '<option value="">All Categories</option>';
        allCategories.forEach(c => {
          optionsHtml += `<option value="${c.id}">${escapeHtml(c.name)}</option>`;
        });
        filterSelect.innerHTML = optionsHtml;
        filterSelect.value = curVal;
        syncModernSelect(filterSelect);
      }

      filterCategories(false);
    }
  } catch (err) {
    console.error('Error loading categories:', err);
    if (tbody) tbody.innerHTML = `<tr><td colspan="5" class="text-center text-danger" style="padding: 24px;">Failed to load categories.</td></tr>`;
    renderPaginationFooter('categories', 0);
  }
}

function filterCategories(resetPage = true) {
  if (resetPage && typeof paginationState !== 'undefined' && paginationState.categories) {
    paginationState.categories.page = 1;
  }
  const search = (document.getElementById('categorySearchInput')?.value || '').trim().toLowerCase();
  let filtered = allCategories;

  if (search) {
    filtered = allCategories.filter(c => {
      const nameMatch = c.name && c.name.toLowerCase().includes(search);
      const descMatch = c.description && c.description.toLowerCase().includes(search);
      const subMatch = Array.isArray(c.subcategories) && c.subcategories.some(s => s.name && s.name.toLowerCase().includes(search));
      const idMatch = String(c.id).includes(search);
      return nameMatch || descMatch || subMatch || idMatch;
    });
  }

  renderCategoriesTable(filtered);
}

function renderCategoriesTable(categoriesList) {
  const tbody = document.getElementById('categoriesTableBody');
  if (!tbody) return;

  if (!categoriesList || categoriesList.length === 0) {
    const search = document.getElementById('categorySearchInput')?.value.trim();
    tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted" style="padding: 36px 16px;">${search ? `No categories matched "${escapeHtml(search)}".` : 'No categories created yet. Click "Add Category" above to create one.'}</td></tr>`;
    renderPaginationFooter('categories', 0);
    return;
  }

  const pageItems = paginateArray(categoriesList, 'categories');

  tbody.innerHTML = pageItems.map(c => {
    const subs = c.subcategories || [];

    return `
      <tr>
        <td style="text-align: center; vertical-align: middle;">
          <span class="cat-id-badge">#${c.id}</span>
        </td>
        <td style="vertical-align: middle;">
          <div class="cat-title-cell">
            <span class="cat-name-text">${escapeHtml(c.name)}</span>
            ${c.description ? `<div class="cat-desc-text">${escapeHtml(c.description)}</div>` : ''}
          </div>
        </td>
        <td style="vertical-align: middle;">
          ${subs.length > 0 ? `
            <button type="button" class="subcat-pill-btn" onclick="openSubcategoriesPopup(${c.id})" title="Click to view and manage ${subs.length} subcategories">
              <span>${subs.length} Subcategor${subs.length === 1 ? 'y' : 'ies'}</span>
              <svg class="subcat-pill-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M7 17l9.2-9.2M17 17V7.8H7.8"/></svg>
            </button>
          ` : `
            <button type="button" class="subcat-pill-btn empty" onclick="openSubcategoriesPopup(${c.id})" title="Click to add subcategories to ${escapeHtml(c.name)}">
              <span>+ Add Subcategory</span>
            </button>
          `}
        </td>
        <td style="vertical-align: middle;">
          <span class="cat-product-count">${c.total_products || c.product_count || 0} items</span>
        </td>
        <td style="text-align: right; vertical-align: middle; white-space: nowrap;">
          <div class="cat-actions-cell">
            <button type="button" class="btn btn-sm btn-ghost cat-add-sub-btn" title="Manage subcategories for ${escapeHtml(c.name)}" onclick="openSubcategoriesPopup(${c.id})">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="width: 13px; height: 13px;"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
              <span>Subcategories</span>
            </button>
            <button type="button" class="btn-icon" title="Edit Category" onclick="openCategoryModal(${c.id})">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
            </button>
            <button type="button" class="btn-icon delete" title="Delete Category" onclick="deleteCategory(${c.id}, '${escapeHtml(c.name)}')">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  renderPaginationFooter('categories', categoriesList.length);
}

function openCategoryModal(categoryId = null) {
  const modal = document.getElementById('categoryModal');
  const form = document.getElementById('categoryForm');
  const title = document.getElementById('categoryModalTitle');
  const saveBtn = document.getElementById('saveCategoryBtn');
  if (!modal) return;
  form?.reset();

  if (categoryId) {
    const cat = allCategories.find(c => c.id === categoryId);
    if (!cat) return;

    if (title) title.innerText = `Edit Category: ${cat.name}`;
    if (saveBtn) saveBtn.innerText = 'Update Category';
    document.getElementById('catFormId').value = cat.id;
    document.getElementById('catFormName').value = cat.name;
    document.getElementById('catFormSlug').value = cat.slug;
    document.getElementById('catFormDesc').value = cat.description || '';

    modalSubcategories = (cat.subcategories || []).map(s => ({
      id: s.id,
      name: s.name,
      slug: s.slug,
      description: s.description || ''
    }));
  } else {
    if (title) title.innerText = 'Add New Category';
    if (saveBtn) saveBtn.innerText = 'Create Category';
    document.getElementById('catFormId').value = '';
    modalSubcategories = [];
  }

  renderModalSubcategories();
  modal.style.display = 'flex';
  document.getElementById('catFormName')?.focus();
}

function closeCategoryModal() {
  document.getElementById('categoryModal').style.display = 'none';
}

async function handleSaveCategory(e) {
  e.preventDefault();
  const id = document.getElementById('catFormId').value;
  const name = document.getElementById('catFormName').value.trim();
  let slug = (document.getElementById('catFormSlug')?.value || '').trim();
  if (!slug && name) slug = slugify(name);
  const description = document.getElementById('catFormDesc').value.trim();

  const payload = {
    name,
    slug,
    description,
    subcategories: modalSubcategories
  };

  try {
    const url = id ? `${API_BASE}/categories/${id}` : `${API_BASE}/categories`;
    const method = id ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
      showToast(id ? 'Category updated successfully.' : 'Category created successfully.', 'success');
      closeCategoryModal();
      loadCategories();
      loadDashboardStats();
    } else {
      showToast(data.message || 'Error saving category.', 'error');
    }
  } catch (err) {
    showToast('Failed to save category.', 'error');
  }
}

// Single Subcategory Modal handlers
window.openAddSubCategoryToParent = function(parentId, parentName) {
  document.getElementById('subCategoryForm')?.reset();
  document.getElementById('singleSubCatId').value = '';
  document.getElementById('singleSubCatParentId').value = parentId;
  document.getElementById('singleSubCatParentName').value = parentName;
  document.getElementById('subCategoryModalTitle').innerText = `Add Subcategory to "${parentName}"`;
  document.getElementById('saveSubCategoryBtn').innerText = 'Add Subcategory';
  document.getElementById('subCategoryModal').style.display = 'flex';
  document.getElementById('singleSubCatName')?.focus();
};

window.openEditSubCategory = function(subId) {
  let foundSub = null;
  let foundParent = null;

  for (const cat of allCategories) {
    if (cat.subcategories) {
      const sub = cat.subcategories.find(s => s.id === subId);
      if (sub) {
        foundSub = sub;
        foundParent = cat;
        break;
      }
    }
  }

  if (!foundSub) return;

  document.getElementById('singleSubCatId').value = foundSub.id;
  document.getElementById('singleSubCatParentId').value = foundParent.id;
  document.getElementById('singleSubCatParentName').value = foundParent.name;
  document.getElementById('singleSubCatName').value = foundSub.name;
  document.getElementById('singleSubCatSlug').value = foundSub.slug;
  document.getElementById('singleSubCatDesc').value = foundSub.description || '';
  document.getElementById('subCategoryModalTitle').innerText = `Edit Subcategory: ${foundSub.name}`;
  document.getElementById('saveSubCategoryBtn').innerText = 'Update Subcategory';
  document.getElementById('subCategoryModal').style.display = 'flex';
  document.getElementById('singleSubCatName')?.focus();
};

function closeSubCategoryModal() {
  document.getElementById('subCategoryModal').style.display = 'none';
}
window.closeSubCategoryModal = closeSubCategoryModal;

async function handleSaveSubCategory(e) {
  e.preventDefault();
  const subId = document.getElementById('singleSubCatId').value;
  const parentId = document.getElementById('singleSubCatParentId').value;
  const name = document.getElementById('singleSubCatName').value.trim();
  let slug = (document.getElementById('singleSubCatSlug')?.value || '').trim();
  if (!slug && name) slug = slugify(name);
  const description = document.getElementById('singleSubCatDesc').value.trim();

  const payload = {
    name,
    slug,
    description,
    parent_id: parseInt(parentId)
  };

  try {
    const url = subId ? `${API_BASE}/categories/${subId}` : `${API_BASE}/categories`;
    const method = subId ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
      showToast(subId ? 'Subcategory updated successfully.' : 'Subcategory added successfully.', 'success');
      closeSubCategoryModal();
      await loadCategories();
      loadDashboardStats();
      if (currentPopupParentId) {
        renderPopupSubcategories(currentPopupParentId);
      }
    } else {
      showToast(data.message || 'Error saving subcategory.', 'error');
    }
  } catch (err) {
    showToast('Failed to save subcategory.', 'error');
  }
}

window.deleteSubCategory = async function(subId, subName) {
  const confirmed = await showDeleteConfirm({
    title: 'Delete Subcategory',
    message: `Are you sure you want to delete subcategory "${subName}"? Products in this subcategory will become uncategorized.`,
    confirmText: 'Delete'
  });
  if (!confirmed) return;

  try {
    const res = await fetch(`${API_BASE}/categories/${subId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    const data = await res.json();
    if (data.success) {
      showToast(`Subcategory "${subName}" deleted.`, 'success');
      await loadCategories();
      loadProducts();
      loadDashboardStats();
      if (currentPopupParentId) {
        renderPopupSubcategories(currentPopupParentId);
      }
    } else {
      showToast(data.message || 'Failed to delete subcategory.', 'error');
    }
  } catch (err) {
    showToast('Failed to delete subcategory.', 'error');
  }
};

/* ==========================================================================
   POPUP MODAL: SUBCATEGORIES MANAGEMENT
   ========================================================================== */
let currentPopupParentId = null;

window.openSubcategoriesPopup = function(catId) {
  currentPopupParentId = catId;
  const cat = allCategories.find(c => c.id === catId);
  if (!cat) return;

  const title = document.getElementById('subcatPopupTitle');
  if (title) title.innerText = `${cat.name}`;

  const parentIdInput = document.getElementById('popupParentId');
  if (parentIdInput) parentIdInput.value = cat.id;

  const nameInput = document.getElementById('popupSubcatName');
  const slugInput = document.getElementById('popupSubcatSlug');
  if (nameInput) nameInput.value = '';
  if (slugInput) slugInput.value = '';

  renderPopupSubcategories(catId);

  const modal = document.getElementById('subcategoriesPopupModal');
  if (modal) modal.style.display = 'flex';
  if (nameInput) nameInput.focus();
};

window.closeSubcategoriesPopup = function() {
  const modal = document.getElementById('subcategoriesPopupModal');
  if (modal) modal.style.display = 'none';
  currentPopupParentId = null;
};

window.renderPopupSubcategories = function(catId) {
  const cat = allCategories.find(c => c.id === catId);
  const container = document.getElementById('popupSubcategoriesList');
  const countSpan = document.getElementById('popupSubcatCount');
  if (!container) return;

  const subs = cat?.subcategories || [];
  if (countSpan) countSpan.innerText = subs.length;

  if (subs.length === 0) {
    container.innerHTML = `
      <div class="subcat-popup-empty">
        No subcategories created yet for "<strong>${escapeHtml(cat ? cat.name : 'this category')}</strong>".
        <div style="margin-top: 6px; font-size: 12px; color: var(--text-muted);">Use the quick form above to add your first subcategory.</div>
      </div>
    `;
    return;
  }

  container.innerHTML = subs.map(s => `
    <div class="subcat-popup-item">
      <div class="subcat-popup-item-info">
        <span class="subcat-popup-item-name">${escapeHtml(s.name)}</span>
        <span class="subcat-popup-item-slug">/${escapeHtml(s.slug)}</span>
        <span class="subcat-popup-item-count">${s.product_count || 0} items</span>
      </div>
      <div class="subcat-popup-item-actions">
        <button type="button" class="btn-icon" title="Edit Subcategory" onclick="openEditSubCategoryFromPopup(${s.id})">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
        </button>
        <button type="button" class="btn-icon delete" title="Delete Subcategory" onclick="deleteSubCategoryFromPopup(${s.id}, '${escapeHtml(s.name)}')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
        </button>
      </div>
    </div>
  `).join('');
};

window.handlePopupAddSubcategory = async function(e) {
  e.preventDefault();
  const parentId = parseInt(document.getElementById('popupParentId').value);
  const name = document.getElementById('popupSubcatName').value.trim();
  let slug = document.getElementById('popupSubcatSlug').value.trim();

  if (!name) {
    showToast('Please enter a subcategory name.', 'error');
    return;
  }

  if (!slug) slug = slugify(name);

  const addBtn = document.getElementById('popupAddSubcatBtn');
  if (addBtn) addBtn.disabled = true;

  try {
    const res = await fetch(`${API_BASE}/categories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify({
        name,
        slug,
        parent_id: parentId
      })
    });

    const data = await res.json();
    if (data.success) {
      showToast(`Subcategory "${name}" added successfully.`, 'success');
      document.getElementById('popupSubcatName').value = '';
      document.getElementById('popupSubcatSlug').value = '';
      await loadCategories();
      renderPopupSubcategories(parentId);
      document.getElementById('popupSubcatName')?.focus();
    } else {
      showToast(data.message || 'Error adding subcategory.', 'error');
    }
  } catch (err) {
    showToast('Failed to add subcategory.', 'error');
  } finally {
    if (addBtn) addBtn.disabled = false;
  }
};

window.openEditSubCategoryFromPopup = function(subId) {
  openEditSubCategory(subId);
};

window.deleteSubCategoryFromPopup = async function(subId, subName) {
  await deleteSubCategory(subId, subName);
};

window.deleteCategory = async function(id, catName) {
  const cat = allCategories.find(c => c.id === id);
  const subCount = cat?.subcategories?.length || 0;
  const confirmMsg = subCount > 0
    ? `Are you sure you want to delete category "${catName || 'this category'}" and all its ${subCount} subcategories? Any associated products will become uncategorized.`
    : `Are you sure you want to delete category "${catName || 'this category'}"? Any associated products will become uncategorized.`;

  const confirmed = await showDeleteConfirm({
    title: 'Delete Category',
    message: confirmMsg,
    confirmText: 'Delete'
  });
  if (!confirmed) return;

  try {
    const res = await fetch(`${API_BASE}/categories/${id}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    const data = await res.json();
    if (data.success) {
      showToast('Category deleted successfully.', 'success');
      loadCategories();
      loadProducts();
      loadDashboardStats();
    } else {
      showToast(data.message || 'Failed to delete category.', 'error');
    }
  } catch (err) {
    showToast('Failed to delete category.', 'error');
  }
};

/* ==========================================================================
   TAB 3.5: BRANDS MANAGEMENT
   ========================================================================== */

async function loadBrands() {
  const tbody = document.getElementById('brandsTableBody');
  if (!tbody) return;

  try {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center" style="padding: 30px;"><div class="loading-spinner"></div> Loading brands...</td></tr>`;

    const res = await fetch(`${API_BASE}/brands?_t=${Date.now()}`, { cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } });
    const data = await res.json();

    if (data.success && Array.isArray(data.brands)) {
      allBrands = data.brands;
      updateBrandDatalist();
      filterBrands(false);
    } else {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted" style="padding: 30px;">No brands found. Click "Add Brand" to create one.</td></tr>`;
      renderPaginationFooter('brands', 0);
    }
  } catch (err) {
    console.error('Error loading brands:', err);
    tbody.innerHTML = `<tr><td colspan="7" class="text-center text-danger" style="padding: 30px;">Failed to load brands from server.</td></tr>`;
    renderPaginationFooter('brands', 0);
  }
}

function updateBrandDatalist() {
  const datalist = document.getElementById('brandOptions');
  if (datalist && allBrands.length > 0) {
    datalist.innerHTML = allBrands.map(b => `<option value="${escapeHtml(b.name)}">`).join('');
  }
}

function filterBrands(resetPage = true) {
  if (resetPage && typeof paginationState !== 'undefined' && paginationState.brands) {
    paginationState.brands.page = 1;
  }
  const query = (document.getElementById('brandSearchInput')?.value || '').toLowerCase().trim();
  let filtered = allBrands;
  if (query) {
    filtered = allBrands.filter(b => 
      (b.name && b.name.toLowerCase().includes(query)) ||
      (b.slug && b.slug.toLowerCase().includes(query)) ||
      (b.description && b.description.toLowerCase().includes(query)) ||
      (b.website && b.website.toLowerCase().includes(query))
    );
  }
  renderBrands(filtered);
}

function renderBrands(brandsList) {
  const tbody = document.getElementById('brandsTableBody');
  if (!tbody) return;

  if (!brandsList || brandsList.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="text-center text-muted" style="padding: 40px 20px;">
          <div style="font-size: 15px; font-weight: 600; margin-bottom: 6px;">No brands match your search</div>
          <div style="font-size: 13px;">Try another search term or click "Add Brand" above to register a new brand.</div>
        </td>
      </tr>
    `;
    renderPaginationFooter('brands', 0);
    return;
  }

  const pageItems = paginateArray(brandsList, 'brands');

  tbody.innerHTML = pageItems.map(b => {
    const hasImage = b.image && b.image.trim();
    const websiteUrl = b.website && b.website.trim() ? b.website.trim() : null;

    return `
      <tr>
        <td>
          ${hasImage ? `
            <img src="${escapeHtml(b.image)}" alt="${escapeHtml(b.name)}" class="table-thumb" style="object-fit: contain; background: #ffffff; padding: 4px;" onerror="this.onerror=null; this.src='/Superlight-Logo-01.svg';" />
          ` : `
            <div class="table-thumb" style="display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 16px; color: var(--brand); background: var(--brand-light);">
              ${(b.name || 'B').charAt(0).toUpperCase()}
            </div>
          `}
        </td>
        <td>
          <div style="font-weight: 700; color: var(--text-primary); font-size: 14px;">
            ${escapeHtml(b.name)}
          </div>
          ${b.description ? `
            <div class="text-muted" style="font-size: 12px; margin-top: 3px; max-width: 280px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
              ${escapeHtml(b.description)}
            </div>
          ` : ''}
        </td>
        <td>
          <code>${escapeHtml(b.slug)}</code>
        </td>
        <td>
          ${websiteUrl ? `
            <a href="${escapeHtml(websiteUrl)}" target="_blank" rel="noopener noreferrer" style="color: var(--brand); display: inline-flex; align-items: center; gap: 4px; font-size: 12.5px; text-decoration: none;">
              <span>Visit Site</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
            </a>
          ` : `
            <span class="text-muted" style="font-size: 12.5px;">—</span>
          `}
        </td>
        <td>
          <span style="font-weight: 700; color: var(--text-primary);">${b.product_count || 0} items</span>
        </td>
        <td>
          ${b.is_featured ? `
            <span class="status-chip completed" style="font-size: 10.5px;">Featured</span>
          ` : `
            <span class="status-chip pending" style="font-size: 10.5px; background: #f1f5f9; color: #64748b; border-color: #e2e8f0;">Standard</span>
          `}
        </td>
        <td style="text-align: right;">
          <button type="button" class="btn-icon" title="Edit Brand" onclick="openBrandModal(${b.id})">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
          </button>
          <button type="button" class="btn-icon delete" title="Delete Brand" onclick="deleteBrand(${b.id}, '${escapeHtml(b.name)}')">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          </button>
        </td>
      </tr>
    `;
  }).join('');

  renderPaginationFooter('brands', brandsList.length);
}

window.openBrandModal = function(brandId = null) {
  const modal = document.getElementById('brandModal');
  const form = document.getElementById('brandForm');
  const title = document.getElementById('brandModalTitle');
  const saveBtn = document.getElementById('saveBrandBtn');
  if (!modal) return;

  form?.reset();
  document.getElementById('brandFormId').value = '';

  if (brandId) {
    const brand = allBrands.find(b => b.id === brandId);
    if (!brand) return;

    if (title) title.innerText = `Edit Brand: ${brand.name}`;
    if (saveBtn) saveBtn.innerText = 'Update Brand';

    document.getElementById('brandFormId').value = brand.id;
    document.getElementById('brandFormName').value = brand.name || '';
    document.getElementById('brandFormSlug').value = brand.slug || '';
    document.getElementById('brandFormImage').value = brand.image || '';
    document.getElementById('brandFormWebsite').value = brand.website || '';
    document.getElementById('brandFormDesc').value = brand.description || '';
    document.getElementById('brandFormFeatured').checked = !!brand.is_featured;
  } else {
    if (title) title.innerText = 'Add New Brand';
    if (saveBtn) saveBtn.innerText = 'Create Brand';
  }

  modal.style.display = 'flex';
  setTimeout(() => document.getElementById('brandFormName')?.focus(), 80);
};

window.closeBrandModal = function() {
  const modal = document.getElementById('brandModal');
  if (modal) modal.style.display = 'none';
};

window.handleSaveBrand = async function(e) {
  if (e && e.preventDefault) e.preventDefault();

  const id = document.getElementById('brandFormId')?.value;
  const name = document.getElementById('brandFormName')?.value.trim();
  const slug = document.getElementById('brandFormSlug')?.value.trim();
  const image = document.getElementById('brandFormImage')?.value.trim();
  const website = document.getElementById('brandFormWebsite')?.value.trim();
  const description = document.getElementById('brandFormDesc')?.value.trim();
  const is_featured = document.getElementById('brandFormFeatured')?.checked ? 1 : 0;

  if (!name) {
    showToast('Brand name is required.', 'error');
    return;
  }

  const payload = {
    name,
    slug: slug || slugify(name),
    image,
    website,
    description,
    is_featured
  };

  const saveBtn = document.getElementById('saveBrandBtn');
  const originalText = saveBtn ? saveBtn.innerText : '';
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.innerText = 'Saving...';
  }

  try {
    const url = id ? `${API_BASE}/brands/${id}` : `${API_BASE}/brands`;
    const method = id ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (data.success) {
      showToast(id ? 'Brand updated successfully.' : 'Brand created successfully.', 'success');
      closeBrandModal();
      loadBrands();
      loadDashboardStats();
    } else {
      showToast(data.message || 'Error saving brand.', 'error');
    }
  } catch (err) {
    showToast('Failed to save brand to backend.', 'error');
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.innerText = originalText;
    }
  }
};

window.deleteBrand = async function(id, name) {
  const confirmed = await showDeleteConfirm({
    title: 'Delete Brand',
    message: `Are you sure you want to permanently delete the brand "${name}"?`,
    confirmText: 'Delete'
  });
  if (!confirmed) return;

  try {
    const res = await fetch(`${API_BASE}/brands/${id}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${authToken}` }
    });

    const data = await res.json();
    if (data.success) {
      showToast(`Brand "${name}" deleted.`, 'success');
      loadBrands();
      loadDashboardStats();
    } else {
      showToast(data.message || 'Error deleting brand.', 'error');
    }
  } catch (err) {
    showToast('Failed to connect to backend.', 'error');
  }
};

window.handleBrandImageUpload = async function(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  try {
    showToast('Uploading brand logo...', 'info');
    const compressed = await fastCompressImage(file, 800, 0.9);
    const formData = new FormData();
    formData.append('image', compressed);

    const res = await fetch(`${API_BASE}/upload`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${authToken}` },
      body: formData
    });
    const data = await res.json();
    if (data.success && data.url) {
      document.getElementById('brandFormImage').value = data.url;
      showToast('Logo uploaded successfully!', 'success');
    } else {
      showToast(data.message || 'Upload failed.', 'error');
    }
  } catch (err) {
    showToast('Error uploading image to server.', 'error');
  }
};

/* ==========================================================================
   TAB 4: ORDERS
   ========================================================================== */
let allOrders = [];

async function loadOrders() {
  const tbody = document.getElementById('ordersTableBody');
  try {
    const res = await fetch(`${API_BASE}/orders`, {
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    const data = await res.json();
    if (data.success) {
      allOrders = data.orders || [];
      filterOrders(false);
    } else {
      if (tbody) tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted">${escapeHtml(data.message || 'Failed to load orders.')}</td></tr>`;
      renderPaginationFooter('orders', 0);
    }
  } catch (err) {
    console.error('Error loading orders:', err);
    if (tbody) tbody.innerHTML = `<tr><td colspan="8" class="text-center text-danger" style="padding: 24px;">Failed to load orders.</td></tr>`;
    renderPaginationFooter('orders', 0);
  }
}

function filterOrders(resetPage = true) {
  if (resetPage && typeof paginationState !== 'undefined' && paginationState.orders) {
    paginationState.orders.page = 1;
  }
  const query = (document.getElementById('orderSearchInput')?.value || '').trim().toLowerCase();
  const statusFilter = document.getElementById('orderStatusFilter')?.value || '';

  let filtered = allOrders;
  if (query || statusFilter) {
    filtered = allOrders.filter(o => {
      if (statusFilter) {
        if (statusFilter === 'Delivered') {
          if (o.status !== 'Delivered' && o.status !== 'Completed') return false;
        } else if (o.status !== statusFilter) {
          return false;
        }
      }
      if (query) {
        const orderNum = (o.order_number || '').toLowerCase();
        const customer = (o.customer_name || '').toLowerCase();
        const email = (o.customer_email || '').toLowerCase();
        const phone = (o.customer_phone || '').toLowerCase();
        const loc = (o.delivery_location || '').toLowerCase();
        const notes = (o.notes || '').toLowerCase();
        const itemsMatch = Array.isArray(o.items) && o.items.some(it => (it.name || '').toLowerCase().includes(query));

        if (!orderNum.includes(query) && !customer.includes(query) && !email.includes(query) && 
            !phone.includes(query) && !loc.includes(query) && !notes.includes(query) && !itemsMatch) {
          return false;
        }
      }
      return true;
    });
  }

  renderOrdersTable(filtered);
}

function renderOrdersTable(ordersList) {
  const tbody = document.getElementById('ordersTableBody');
  if (!tbody) return;

  if (!ordersList || ordersList.length === 0) {
    const query = document.getElementById('orderSearchInput')?.value.trim();
    tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted" style="padding: 32px;">${query ? `No orders matched "${escapeHtml(query)}".` : 'No orders found.'}</td></tr>`;
    renderPaginationFooter('orders', 0);
    return;
  }

  const pageItems = paginateArray(ordersList, 'orders');

  tbody.innerHTML = pageItems.map(o => `
    <tr>
      <td>
        <strong>${escapeHtml(o.order_number)}</strong>
        ${o.order_source === 'WhatsApp' ? '<div style="margin-top:4px;"><span style="display:inline-block; font-size:10.5px; font-weight:600; padding:2px 6px; border-radius:4px; background:#dcfce7; color:#15803d;">WhatsApp</span></div>' : ''}
      </td>
      <td>
        <div style="font-weight:600; color:var(--text-main);">${escapeHtml(o.customer_name)}</div>
      </td>
      <td>
        <div>${escapeHtml(o.customer_email || '')}</div>
        <div class="text-muted" style="font-size:12px;">📞 ${escapeHtml(o.customer_phone || '')}</div>
        ${o.delivery_location ? `<div style="font-size:11.5px; color:#e6005c; margin-top:2px;">📍 ${escapeHtml(o.delivery_location)}</div>` : ''}
        ${o.notes ? `<div style="font-size:11px; color:#6b7280; font-style:italic; margin-top:2px;">📝 ${escapeHtml(o.notes)}</div>` : ''}
      </td>
      <td>
        <span style="font-size:12px; line-height: 1.4;">
          ${Array.isArray(o.items) ? o.items.map(it => `• <strong>${it.qty || it.quantity || 1}x</strong> ${escapeHtml(it.name)}`).join('<br>') : ''}
        </span>
      </td>
      <td><strong>AED ${Number(o.total_amount).toFixed(2)}</strong></td>
      <td>
        <select class="filter-select" style="padding:4px 8px; font-size:12px;" onchange="updateOrderStatus(${o.id}, this.value)">
          <option value="Pending" ${o.status === 'Pending' ? 'selected' : ''}>Pending</option>
          <option value="Processing" ${o.status === 'Processing' ? 'selected' : ''}>Processing</option>
          <option value="Delivered" ${o.status === 'Delivered' || o.status === 'Completed' ? 'selected' : ''}>Delivered</option>
          <option value="Cancelled" ${o.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
        </select>
      </td>
      <td>${new Date(o.created_at).toLocaleDateString()}</td>
      <td>
        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="status-chip ${(o.status === 'Completed' ? 'delivered' : (o.status || 'pending')).toLowerCase()}">${escapeHtml(o.status === 'Completed' ? 'Delivered' : (o.status || 'Pending'))}</span>
          <button class="btn-icon delete" title="Delete Order" onclick="deleteOrder(${o.id}, '${escapeHtml(o.order_number || '')}')">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          </button>
        </div>
      </td>
    </tr>
  `).join('');

  renderPaginationFooter('orders', ordersList.length);
}

async function updateOrderStatus(orderId, newStatus) {
  try {
    const res = await fetch(`${API_BASE}/orders/${orderId}/status`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify({ status: newStatus })
    });
    const data = await res.json();
    if (data.success) {
      showToast(`Order updated to ${newStatus}.`, 'success');
      loadOrders();
      loadDashboardStats();
    }
  } catch (err) {
    showToast('Failed to update order status.', 'error');
  }
}

async function deleteOrder(orderId, orderNumber) {
  const confirmed = await showDeleteConfirm({
    title: 'Delete Order',
    message: `Are you sure you want to permanently delete order ${orderNumber ? `#${orderNumber}` : `#${orderId}`}? This action cannot be undone.`,
    confirmText: 'Delete'
  });
  if (!confirmed) return;

  try {
    const res = await fetch(`${API_BASE}/orders/${orderId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    const data = await res.json();
    if (data.success) {
      showToast('Order deleted successfully.', 'success');
      loadOrders();
      loadDashboardStats();
    } else {
      showToast(data.message || 'Failed to delete order.', 'error');
    }
  } catch (err) {
    showToast('Failed to delete order.', 'error');
  }
}

/* ==========================================================================
   TAB 5: REGISTERED USERS
   ========================================================================== */
let allUsers = [];
let currentModalUser = null;

async function loadUsers() {
  const tbody = document.getElementById('usersTableBody');
  const summaryEl = document.getElementById('userCountSummary');
  try {
    const res = await fetch(`${API_BASE}/admin/users`, {
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    const data = await res.json();
    if (data.success) {
      allUsers = data.users || [];
      if (summaryEl) {
        summaryEl.innerText = `${allUsers.length} user${allUsers.length === 1 ? '' : 's'} registered`;
      }
      const badge = document.getElementById('usersCountBadge');
      if (badge) {
        badge.innerText = allUsers.length;
        badge.style.display = allUsers.length > 0 ? 'inline-block' : 'none';
      }
      const statEl = document.getElementById('statTotalUsers');
      if (statEl) statEl.innerText = allUsers.length;

      filterUsers(false);
    } else {
      if (tbody) tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted">${escapeHtml(data.message || 'Failed to load users.')}</td></tr>`;
      renderPaginationFooter('users', 0);
    }
  } catch (err) {
    console.error('Error loading registered users:', err);
    if (tbody) tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted">Error loading registered users: ${escapeHtml(err.message)}</td></tr>`;
    renderPaginationFooter('users', 0);
  }
}

function filterUsers(resetPage = true) {
  if (resetPage && typeof paginationState !== 'undefined' && paginationState.users) {
    paginationState.users.page = 1;
  }
  const query = (document.getElementById('userSearchInput')?.value || '').trim().toLowerCase();
  const authFilter = document.getElementById('userAuthFilter')?.value || '';
  const sortFilter = document.getElementById('userSortFilter')?.value || 'newest';

  let filtered = allUsers.filter(u => {
    // Search query
    if (query) {
      const name = (u.name || '').toLowerCase();
      const username = (u.username || '').toLowerCase();
      const email = (u.email || '').toLowerCase();
      const phone = (u.phone || '').toLowerCase();
      if (!name.includes(query) && !username.includes(query) && !email.includes(query) && !phone.includes(query)) {
        return false;
      }
    }
    // Auth method filter
    if (authFilter) {
      if (u.auth_provider !== authFilter) return false;
    }
    return true;
  });

  // Sorting
  if (sortFilter === 'newest') {
    filtered.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  } else if (sortFilter === 'oldest') {
    filtered.sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0));
  } else if (sortFilter === 'name') {
    filtered.sort((a, b) => (a.name || a.username || '').localeCompare(b.name || b.username || ''));
  } else if (sortFilter === 'orders') {
    filtered.sort((a, b) => (b.order_count || 0) - (a.order_count || 0));
  } else if (sortFilter === 'spend') {
    filtered.sort((a, b) => (b.total_spent || 0) - (a.total_spent || 0));
  }

  renderUsersTable(filtered);
}

function renderUsersTable(users) {
  const tbody = document.getElementById('usersTableBody');
  if (!tbody) return;

  if (!users || users.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted" style="padding: 26px;">No registered users match your criteria.</td></tr>`;
    renderPaginationFooter('users', 0);
    return;
  }

  const pageItems = paginateArray(users, 'users');

  tbody.innerHTML = pageItems.map(u => {
    const initial = (u.name || u.username || 'U').charAt(0).toUpperCase();
    const avatarHtml = u.avatar 
      ? `<div class="user-avatar-circle"><img src="${escapeHtml(u.avatar)}" alt="${escapeHtml(u.name || u.username)}" onerror="this.parentElement.innerText='${initial}'" /></div>`
      : `<div class="user-avatar-circle">${initial}</div>`;

    const authBadge = u.auth_provider === 'google'
      ? `<span class="auth-method-chip google">
          <svg viewBox="0 0 24 24" width="13" height="13"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
          <span>Google</span>
        </span>`
      : `<span class="auth-method-chip email">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
          <span>Email & Pass</span>
        </span>`;

    const formattedDate = u.created_at ? new Date(u.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : 'N/A';
    const timeAgo = formatTimeAgo(u.created_at);

    return `
      <tr>
        <td>
          <div class="user-avatar-cell">
            ${avatarHtml}
            <div>
              <div class="user-name-title">${escapeHtml(u.name || u.username)}</div>
              <span class="user-role-badge">${escapeHtml(u.role || 'customer')}</span>
            </div>
          </div>
        </td>
        <td>
          <span class="user-handle-sub">@${escapeHtml(u.username)}</span>
        </td>
        <td>
          <a href="mailto:${escapeHtml(u.email)}" style="color: var(--brand); font-weight: 500; text-decoration: none;">
            ${escapeHtml(u.email)}
          </a>
        </td>
        <td>
          <span style="font-size: 12.5px; color: ${u.phone ? 'var(--text-body)' : 'var(--text-muted)'};">
            ${escapeHtml(u.phone || '—')}
          </span>
        </td>
        <td>
          ${authBadge}
        </td>
        <td>
          <div>${formattedDate}</div>
          <div class="text-muted" style="font-size: 11px;">${timeAgo}</div>
        </td>
        <td>
          <div style="display: flex; gap: 6px; align-items: center;">
            <button class="btn btn-sm btn-outline" onclick="viewUserDetails(${u.id})">Details</button>
            <button class="btn-icon delete" title="Delete User" onclick="deleteUser(${u.id})">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  renderPaginationFooter('users', users.length);
}

function formatTimeAgo(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  const diffMs = Date.now() - date.getTime();
  if (isNaN(diffMs)) return '';
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

async function viewUserDetails(userId) {
  try {
    const res = await fetch(`${API_BASE}/admin/users/${userId}`, {
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    const data = await res.json();
    if (!data.success || !data.user) {
      showToast('User not found or unable to fetch details.', 'error');
      return;
    }

    const u = data.user;
    currentModalUser = u;

    // Header
    const initial = (u.name || u.username || 'U').charAt(0).toUpperCase();
    const avatarEl = document.getElementById('uModalAvatarCircle');
    if (avatarEl) {
      if (u.avatar) {
        avatarEl.innerHTML = `<img src="${escapeHtml(u.avatar)}" alt="" onerror="this.parentElement.innerText='${initial}'" />`;
      } else {
        avatarEl.innerText = initial;
      }
    }
    document.getElementById('uModalName').innerText = u.name || u.username || 'Customer';
    document.getElementById('uModalUsername').innerText = `@${u.username}`;
    document.getElementById('uModalRole').innerText = u.role || 'customer';

    // Summary banner
    const provEl = document.getElementById('uModalProvider');
    if (provEl) {
      if (u.auth_provider === 'google') {
        provEl.innerHTML = `
          <svg viewBox="0 0 24 24" width="15" height="15"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/></svg>
          <span>Google OAuth</span>
        `;
      } else {
        provEl.innerHTML = `
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
          <span>Email & Password</span>
        `;
      }
    }
    document.getElementById('uModalOrdersCount').innerText = `${u.order_count || 0} order${u.order_count === 1 ? '' : 's'}`;
    document.getElementById('uModalTotalSpent').innerText = `AED ${Number(u.total_spent || 0).toFixed(2)}`;

    // Details Grid
    document.getElementById('uModalId').innerText = `#USR-${u.id}`;
    document.getElementById('uModalSecurityStatus').innerText = u.auth_provider === 'google' 
      ? 'Verified Google Account' 
      : 'Password Hash Encrypted';
    document.getElementById('uModalEmail').innerText = u.email || 'None';
    document.getElementById('uModalPhone').innerText = u.phone || 'Not provided';
    document.getElementById('uModalCreatedAt').innerText = u.created_at ? new Date(u.created_at).toLocaleString() : 'N/A';
    document.getElementById('uModalGoogleId').innerText = u.google_id || 'None (Native account)';

    // Orders table
    const ordersTbody = document.getElementById('uModalOrdersTable');
    const ordersBadge = document.getElementById('uModalOrdersCountBadge');
    if (ordersBadge) ordersBadge.innerText = `${u.orders?.length || 0} total`;

    if (ordersTbody) {
      if (!u.orders || u.orders.length === 0) {
        ordersTbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted" style="padding: 14px;">No procurement orders placed yet.</td></tr>`;
      } else {
        ordersTbody.innerHTML = u.orders.map(o => {
          const displayStatus = o.status === 'Completed' ? 'Delivered' : (o.status || 'Pending');
          return `
          <tr>
            <td style="padding: 8px 12px;"><strong>${escapeHtml(o.order_number)}</strong></td>
            <td style="padding: 8px 12px;">${o.created_at ? new Date(o.created_at).toLocaleDateString() : 'N/A'}</td>
            <td style="padding: 8px 12px;"><strong>AED ${Number(o.total_amount || 0).toFixed(2)}</strong></td>
            <td style="padding: 8px 12px;"><span class="status-chip ${displayStatus.toLowerCase()}">${escapeHtml(displayStatus)}</span></td>
          </tr>
        `;
        }).join('');
      }
    }

    // Actions
    const mailtoBtn = document.getElementById('uModalMailtoBtn');
    if (mailtoBtn) {
      mailtoBtn.href = `mailto:${encodeURIComponent(u.email || '')}?subject=Superlight%20Support`;
    }

    const delBtn = document.getElementById('uModalDeleteBtn');
    if (delBtn) {
      delBtn.onclick = () => deleteUser(u.id);
    }

    document.getElementById('userDetailsModal').style.display = 'flex';
  } catch (err) {
    console.error('Error fetching user profile:', err);
    showToast('Failed to load user details.', 'error');
  }
}

function closeUserDetailsModal() {
  document.getElementById('userDetailsModal').style.display = 'none';
  currentModalUser = null;
}

function copyUserEmail() {
  if (currentModalUser && currentModalUser.email) {
    navigator.clipboard.writeText(currentModalUser.email).then(() => {
      showToast('Email address copied to clipboard!', 'success');
    }).catch(() => {
      showToast('Could not copy email.', 'error');
    });
  }
}

async function deleteUser(userId) {
  const user = allUsers.find(u => u.id === userId) || currentModalUser;
  const username = user ? user.username : userId;

  const confirmed = await showDeleteConfirm({
    title: 'Delete User Account',
    message: `Are you sure you want to permanently delete user account @${username}? This action cannot be undone.`,
    confirmText: 'Delete User'
  });
  if (!confirmed) return;

  try {
    const res = await fetch(`${API_BASE}/admin/users/${userId}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    const data = await res.json();
    if (data.success) {
      showToast(data.message || 'User deleted successfully.', 'success');
      closeUserDetailsModal();
      loadUsers();
      loadDashboardStats();
    } else {
      showToast(data.message || 'Failed to delete user.', 'error');
    }
  } catch (err) {
    showToast('Error deleting user account.', 'error');
  }
}

function exportUsersCSV() {
  if (!allUsers || allUsers.length === 0) {
    showToast('No users available to export.', 'info');
    return;
  }

  const headers = ['User ID', 'Username', 'Name', 'Email', 'Phone', 'Role', 'Sign-in Method', 'Google ID', 'Orders Count', 'Total Spent (AED)', 'Registered Date'];
  const rows = allUsers.map(u => [
    u.id,
    `"${(u.username || '').replace(/"/g, '""')}"`,
    `"${(u.name || '').replace(/"/g, '""')}"`,
    `"${(u.email || '').replace(/"/g, '""')}"`,
    `"${(u.phone || '').replace(/"/g, '""')}"`,
    `"${(u.role || 'customer').replace(/"/g, '""')}"`,
    u.auth_provider === 'google' ? 'Google OAuth' : 'Email & Password',
    `"${(u.google_id || '').replace(/"/g, '""')}"`,
    u.order_count || 0,
    Number(u.total_spent || 0).toFixed(2),
    u.created_at ? new Date(u.created_at).toISOString() : ''
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `superlight_registered_users_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  showToast('Users exported to CSV successfully.', 'success');
}

/* ==========================================================================
   TAB 6: INQUIRIES
   ========================================================================== */
let allInquiries = [];

async function loadInquiries() {
  const tbody = document.getElementById('inquiriesTableBody');
  try {
    const res = await fetch(`${API_BASE}/inquiries`, {
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    const data = await res.json();
    if (data.success) {
      allInquiries = data.inquiries || [];
      filterInquiries(false);
    } else {
      if (tbody) tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted">${escapeHtml(data.message || 'Failed to load inquiries.')}</td></tr>`;
      renderPaginationFooter('inquiries', 0);
    }
  } catch (err) {
    console.error('Error loading inquiries:', err);
    if (tbody) tbody.innerHTML = `<tr><td colspan="7" class="text-center text-danger" style="padding: 24px;">Failed to load inquiries.</td></tr>`;
    renderPaginationFooter('inquiries', 0);
  }
}

function filterInquiries(resetPage = true) {
  if (resetPage && typeof paginationState !== 'undefined' && paginationState.inquiries) {
    paginationState.inquiries.page = 1;
  }
  const query = (document.getElementById('inquirySearchInput')?.value || '').trim().toLowerCase();
  const statusFilter = document.getElementById('inquiryStatusFilter')?.value || '';

  let filtered = allInquiries;
  if (query || statusFilter) {
    filtered = allInquiries.filter(inq => {
      if (statusFilter && inq.status !== statusFilter) return false;
      if (query) {
        const idStr = String(inq.id || '');
        const name = (inq.name || '').toLowerCase();
        const email = (inq.email || '').toLowerCase();
        const phone = (inq.phone || '').toLowerCase();
        const subject = (inq.subject || '').toLowerCase();
        const msg = (inq.message || '').toLowerCase();
        if (!idStr.includes(query) && !name.includes(query) && !email.includes(query) && 
            !phone.includes(query) && !subject.includes(query) && !msg.includes(query)) {
          return false;
        }
      }
      return true;
    });
  }

  renderInquiriesTable(filtered);
}

function renderInquiriesTable(inquiriesList) {
  const tbody = document.getElementById('inquiriesTableBody');
  if (!tbody) return;

  if (!inquiriesList || inquiriesList.length === 0) {
    const query = document.getElementById('inquirySearchInput')?.value.trim();
    tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted" style="padding: 32px;">${query ? `No inquiries matched "${escapeHtml(query)}".` : 'No customer inquiries found.'}</td></tr>`;
    renderPaginationFooter('inquiries', 0);
    return;
  }

  const pageItems = paginateArray(inquiriesList, 'inquiries');

  tbody.innerHTML = pageItems.map(inq => `
    <tr>
      <td>#${inq.id}</td>
      <td><strong>${escapeHtml(inq.name)}</strong></td>
      <td>
        <div>${escapeHtml(inq.email)}</div>
        <div class="text-muted" style="font-size:11px;">${escapeHtml(inq.phone || '')}</div>
      </td>
      <td><strong>${escapeHtml(inq.subject || 'General Inquiry')}</strong></td>
      <td><span class="status-chip ${inq.status.toLowerCase()}">${inq.status}</span></td>
      <td>${new Date(inq.created_at).toLocaleDateString()}</td>
      <td>
        <button class="btn btn-sm btn-outline" onclick="viewInquiry(${inq.id})">Read</button>
        <button class="btn-icon delete" title="Delete" onclick="deleteInquiry(${inq.id})">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
        </button>
      </td>
    </tr>
  `).join('');

  renderPaginationFooter('inquiries', inquiriesList.length);
}

function viewInquiry(inquiryId) {
  const inq = allInquiries.find(i => i.id === inquiryId);
  if (!inq) return;

  document.getElementById('inqModalSubject').innerText = inq.subject || 'Customer Inquiry';
  document.getElementById('inqModalSender').innerText = inq.name;
  document.getElementById('inqModalEmail').innerText = inq.email;
  document.getElementById('inqModalPhone').innerText = inq.phone || 'N/A';
  document.getElementById('inqModalContent').innerText = inq.message;

  const repliedBtn = document.getElementById('inqMarkRepliedBtn');
  repliedBtn.onclick = async () => {
    await fetch(`${API_BASE}/inquiries/${inq.id}/status`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify({ status: 'Replied' })
    });
    showToast('Inquiry marked as replied.', 'success');
    closeInquiryModal();
    loadInquiries();
    loadDashboardStats();
  };

  document.getElementById('inquiryModal').style.display = 'flex';
}

function closeInquiryModal() {
  document.getElementById('inquiryModal').style.display = 'none';
}

async function deleteInquiry(id) {
  const confirmed = await showDeleteConfirm({
    title: 'Delete Inquiry',
    message: 'Are you sure you want to permanently delete this customer inquiry? This action cannot be undone.',
    confirmText: 'Delete'
  });
  if (!confirmed) return;
  try {
    const res = await fetch(`${API_BASE}/inquiries/${id}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    const data = await res.json();
    if (data.success) {
      showToast('Inquiry deleted.', 'success');
      loadInquiries();
      loadDashboardStats();
    }
  } catch (err) {
    showToast('Failed to delete inquiry.', 'error');
  }
}

/* ==========================================================================
   CONFIRM DELETE DIALOG HELPER
   ========================================================================== */
window.showDeleteConfirm = function({
  title = 'Are you sure?',
  message = 'Are you sure you want to delete this item? This action cannot be undone.',
  confirmText = 'Delete',
  cancelText = 'Cancel'
} = {}) {
  return new Promise((resolve) => {
    const modal = document.getElementById('confirmDeleteModal');
    const titleEl = document.getElementById('confirmDeleteTitle');
    const msgEl = document.getElementById('confirmDeleteMessage');
    const confirmBtn = document.getElementById('confirmDeleteConfirmBtn');
    const cancelBtn = document.getElementById('confirmDeleteCancelBtn');
    const btnTextEl = document.getElementById('confirmDeleteBtnText');

    if (!modal || !confirmBtn || !cancelBtn) {
      return resolve(window.confirm(message));
    }

    if (titleEl) titleEl.innerText = title;
    if (msgEl) msgEl.innerText = message;
    if (btnTextEl) btnTextEl.innerText = confirmText;
    if (cancelBtn) cancelBtn.innerText = cancelText;

    modal.style.display = 'flex';

    let isDone = false;

    function cleanup() {
      modal.style.display = 'none';
      confirmBtn.removeEventListener('click', onConfirm);
      cancelBtn.removeEventListener('click', onCancel);
      modal.removeEventListener('click', onBackdrop);
      document.removeEventListener('keydown', onKey);
    }

    function onConfirm(e) {
      if (e) e.preventDefault();
      if (isDone) return;
      isDone = true;
      cleanup();
      resolve(true);
    }

    function onCancel(e) {
      if (e) e.preventDefault();
      if (isDone) return;
      isDone = true;
      cleanup();
      resolve(false);
    }

    function onBackdrop(e) {
      if (e.target === modal) {
        onCancel(e);
      }
    }

    function onKey(e) {
      if (e.key === 'Escape') {
        onCancel(e);
      } else if (e.key === 'Enter') {
        onConfirm(e);
      }
    }

    confirmBtn.addEventListener('click', onConfirm);
    cancelBtn.addEventListener('click', onCancel);
    modal.addEventListener('click', onBackdrop);
    document.addEventListener('keydown', onKey);

    setTimeout(() => {
      cancelBtn.focus();
    }, 50);
  });
};

/* ==========================================================================
   HELPERS & TOASTS
   ========================================================================== */
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerText = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(10px)';
    setTimeout(() => toast.remove(), 250);
  }, 3000);
}

function escapeHtml(str) {
  if (typeof str !== 'string') return str;
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function debounce(fn, ms) {
  let timer;
  return function(...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), ms);
  };
}


/* ==========================================================================
   TAB 7: HOME PAGE BANNERS MANAGEMENT
   ========================================================================== */
let allBanners = [];
let previewSlideIndex = 0;
let previewSlideInterval = null;

async function loadBanners() {
  const container = document.getElementById('bannersGridContainer');
  const countBadge = document.getElementById('bannersSlotBadge');
  const addBtn = document.getElementById('btnAddBanner');
  const bulkBtn = document.getElementById('btnBulkUpload');
  const dropzone = document.getElementById('bannerDropzoneArea');
  const listCountEl = document.getElementById('bannerListCount');

  try {
    const res = await fetch(`${API_BASE}/admin/banners`, {
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    const data = await res.json();
    if (data.success) {
      allBanners = data.banners || [];

      // Update counters
      const count = allBanners.length;
      if (listCountEl) listCountEl.innerText = count;
      if (countBadge) {
        countBadge.innerText = `${count} / 6 Banners`;
        if (count >= 6) {
          countBadge.style.background = '#fef3c7';
          countBadge.style.color = '#b45309';
        } else {
          countBadge.style.background = '#e0f2fe';
          countBadge.style.color = '#0284c7';
        }
      }

      // Sidebar pill
      const sidebarBadge = document.getElementById('bannersCountBadge');
      if (sidebarBadge) {
        sidebarBadge.innerText = count;
        sidebarBadge.style.display = count > 0 ? 'inline-block' : 'none';
      }

      // Disable add/drop if >= 6
      if (addBtn) addBtn.disabled = count >= 6;
      if (bulkBtn) bulkBtn.disabled = count >= 6;
      if (dropzone) {
        dropzone.style.display = count >= 6 ? 'none' : 'block';
      }

      renderBannersList();
      renderPreviewSlider();
    } else {
      if (container) container.innerHTML = `<div class="text-muted text-center" style="padding: 24px;">${escapeHtml(data.message || 'Failed to load banners.')}</div>`;
    }
  } catch (err) {
    console.error('Error loading banners:', err);
    if (container) container.innerHTML = `<div class="text-danger text-center" style="padding: 24px;">Error loading banners.</div>`;
  }
}

function renderBannersList() {
  const container = document.getElementById('bannersGridContainer');
  if (!container) return;

  if (allBanners.length === 0) {
    container.innerHTML = `
      <div style="padding: 36px 20px; text-align: center; color: var(--text-muted);">
        <p style="font-size: 15px; margin-bottom: 8px; font-weight: 600;">No home page banners configured yet.</p>
        <p style="font-size: 13px; margin: 0;">Use the dropzone below or click "+ Add Banner" to upload your first banner image.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = allBanners.map((b, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === allBanners.length - 1;
    const isActive = b.is_active !== 0;

    return `
      <div class="banner-admin-card" data-id="${b.id}">
        <div class="banner-card-img-wrap">
          <img src="${escapeHtml(b.image_url)}" alt="${escapeHtml(b.title || 'Banner Slide')}" onerror="this.src='/home page banner 1.png'" />
          <span class="banner-card-order-badge">Slide #${idx + 1}</span>
        </div>

        <div class="banner-card-info">
          <div style="display: flex; align-items: center; gap: 8px;">
            <div class="banner-card-title">Banner Slide #${idx + 1}</div>
            <span class="status-chip ${isActive ? 'completed' : 'pending'}" style="font-size: 10.5px; padding: 2px 8px; cursor: pointer;" onclick="toggleBannerActive(${b.id})" title="Click to toggle status">
              ${isActive ? 'Active' : 'Disabled'}
            </span>
          </div>
          <div class="banner-card-meta">
            <span><strong>Desktop URL:</strong> <a href="${escapeHtml(b.image_url)}" target="_blank" style="color: var(--brand); text-decoration: none;">${escapeHtml(b.image_url.length > 40 ? b.image_url.substring(0, 37) + '...' : b.image_url)}</a></span>
            ${b.mobile_image_url ? `<span><strong>Mobile:</strong> <a href="${escapeHtml(b.mobile_image_url)}" target="_blank" style="color: var(--text-secondary); text-decoration: none;">Set</a></span>` : '<span style="color: var(--text-muted);">Mobile: Auto (Uses Desktop)</span>'}
          </div>
        </div>

        <div class="banner-card-actions">
          <button type="button" class="btn-icon" title="Move Up" onclick="moveBanner(${idx}, -1)" ${isFirst ? 'disabled style="opacity: 0.3; cursor: not-allowed;"' : ''}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="18 15 12 9 6 15"></polyline></svg>
          </button>
          <button type="button" class="btn-icon" title="Move Down" onclick="moveBanner(${idx}, 1)" ${isLast ? 'disabled style="opacity: 0.3; cursor: not-allowed;"' : ''}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
          </button>
          <button type="button" class="btn btn-sm btn-outline" onclick="openEditBannerModal(${b.id})">Edit</button>
          <button type="button" class="btn-icon delete" title="Delete Banner" onclick="deleteBanner(${b.id})">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function renderPreviewSlider() {
  const slideEl = document.getElementById('bannerPreviewSlide');
  const badgeEl = document.getElementById('bannerPreviewBadge');
  const titleEl = document.getElementById('bannerPreviewTitle');
  const dotsContainer = document.getElementById('bannerPreviewDots');
  if (!slideEl) return;

  const activeBanners = allBanners.filter(b => b.is_active !== 0);

  if (activeBanners.length === 0) {
    slideEl.style.backgroundImage = `url('/home page banner 1.png')`;
    if (badgeEl) badgeEl.innerText = 'Preview';
    if (titleEl) titleEl.innerText = 'No Active Slides (Upload or enable banners)';
    if (dotsContainer) dotsContainer.innerHTML = '';
    return;
  }

  if (previewSlideIndex >= activeBanners.length) previewSlideIndex = 0;
  const current = activeBanners[previewSlideIndex];

  slideEl.style.backgroundImage = `url('${current.image_url}')`;
  if (badgeEl) badgeEl.innerText = `Slide ${previewSlideIndex + 1} of ${activeBanners.length}`;
  if (titleEl) titleEl.innerText = current.title || 'Superlight Electrical & Lighting Solutions';

  if (dotsContainer) {
    dotsContainer.innerHTML = activeBanners.map((_, i) => `
      <span class="dot ${i === previewSlideIndex ? 'active' : ''}" onclick="goToPreviewSlide(${i})"></span>
    `).join('');
  }

  // Clear and restart timer
  if (previewSlideInterval) clearInterval(previewSlideInterval);
  if (activeBanners.length > 1) {
    previewSlideInterval = setInterval(() => {
      const currentActives = allBanners.filter(b => b.is_active !== 0);
      if (currentActives.length > 1) {
        previewSlideIndex = (previewSlideIndex + 1) % currentActives.length;
        renderPreviewSlider();
      }
    }, 4500);
  }
}

function nextPreviewSlide() {
  const activeBanners = allBanners.filter(b => b.is_active !== 0);
  if (activeBanners.length <= 1) return;
  previewSlideIndex = (previewSlideIndex + 1) % activeBanners.length;
  renderPreviewSlider();
}

function prevPreviewSlide() {
  const activeBanners = allBanners.filter(b => b.is_active !== 0);
  if (activeBanners.length <= 1) return;
  previewSlideIndex = (previewSlideIndex - 1 + activeBanners.length) % activeBanners.length;
  renderPreviewSlider();
}

function goToPreviewSlide(index) {
  previewSlideIndex = index;
  renderPreviewSlider();
}

function openAddBannerModal() {
  if (allBanners.length >= 6) {
    showToast('Maximum 6 banners reached. Please delete or edit an existing banner.', 'warning');
    return;
  }

  document.getElementById('bannerFormId').value = '';
  document.getElementById('bannerFormImage').value = '';
  document.getElementById('bannerFormMobileImage').value = '';
  document.getElementById('bannerFormActive').checked = true;

  const preview = document.getElementById('bannerFormPreview');
  const placeholder = document.getElementById('bannerFormPreviewPlaceholder');
  if (preview) { preview.src = ''; preview.style.display = 'none'; }
  if (placeholder) placeholder.style.display = 'block';

  const mobPreview = document.getElementById('bannerFormMobilePreview');
  const mobWrap = document.getElementById('bannerFormMobilePreviewWrap');
  if (mobPreview) { mobPreview.src = ''; mobPreview.style.display = 'none'; }
  if (mobWrap) mobWrap.style.display = 'none';

  document.getElementById('bannerModalTitle').innerText = 'Add Banner Slide';
  document.getElementById('btnSaveBanner').innerText = 'Add Banner';
  document.getElementById('bannerModal').style.display = 'flex';
}

function openEditBannerModal(id) {
  const b = allBanners.find(x => x.id === id);
  if (!b) return;

  document.getElementById('bannerFormId').value = b.id;
  document.getElementById('bannerFormImage').value = b.image_url || '';
  document.getElementById('bannerFormMobileImage').value = b.mobile_image_url || '';
  document.getElementById('bannerFormActive').checked = b.is_active !== 0;

  const preview = document.getElementById('bannerFormPreview');
  const placeholder = document.getElementById('bannerFormPreviewPlaceholder');
  if (preview && b.image_url) {
    preview.src = b.image_url;
    preview.style.display = 'block';
    if (placeholder) placeholder.style.display = 'none';
  } else {
    if (preview) { preview.src = ''; preview.style.display = 'none'; }
    if (placeholder) placeholder.style.display = 'block';
  }

  const mobPreview = document.getElementById('bannerFormMobilePreview');
  const mobWrap = document.getElementById('bannerFormMobilePreviewWrap');
  if (mobPreview && b.mobile_image_url) {
    mobPreview.src = b.mobile_image_url;
    mobPreview.style.display = 'block';
    if (mobWrap) mobWrap.style.display = 'flex';
  } else {
    if (mobPreview) { mobPreview.src = ''; mobPreview.style.display = 'none'; }
    if (mobWrap) mobWrap.style.display = 'none';
  }

  document.getElementById('bannerModalTitle').innerText = `Edit Banner Slide #${b.sort_order || id}`;
  document.getElementById('btnSaveBanner').innerText = 'Save Changes';
  document.getElementById('bannerModal').style.display = 'flex';
}

function closeBannerModal() {
  const modal = document.getElementById('bannerModal');
  if (modal) modal.style.display = 'none';
}

async function handleBannerFormSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('bannerFormId').value;
  const image_url = document.getElementById('bannerFormImage').value.trim();
  const mobile_image_url = document.getElementById('bannerFormMobileImage').value.trim();
  const is_active = document.getElementById('bannerFormActive').checked ? 1 : 0;

  if (!image_url) {
    showToast('Please select or upload a banner image.', 'warning');
    return;
  }

  // Validate web view banner aspect ratio 2048 x 728
  const check = await validateBannerAspectRatio(image_url);
  if (!check.valid) {
    showToast(check.message, 'error');
    return;
  }

  // Validate mobile banner aspect ratio 9:16 portrait (if provided)
  if (mobile_image_url) {
    const mobCheck = await validateMobileBannerAspectRatio(mobile_image_url);
    if (!mobCheck.valid) {
      showToast(mobCheck.message, 'error');
      return;
    }
  }

  const payload = {
    image_url,
    mobile_image_url: mobile_image_url || null,
    is_active
  };

  const btn = document.getElementById('btnSaveBanner');
  if (btn) btn.disabled = true;

  try {
    const url = id ? `${API_BASE}/admin/banners/${id}` : `${API_BASE}/admin/banners`;
    const method = id ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (data.success) {
      showToast(id ? 'Banner updated successfully!' : 'Banner added successfully!', 'success');
      closeBannerModal();
      loadBanners();
    } else {
      showToast(data.message || 'Failed to save banner.', 'error');
    }
  } catch (err) {
    showToast('Error saving banner.', 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function deleteBanner(id) {
  if (!confirm('Are you sure you want to delete this banner slide?')) return;

  try {
    const res = await fetch(`${API_BASE}/admin/banners/${id}`, {
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    const data = await res.json();
    if (data.success) {
      showToast('Banner deleted successfully.', 'success');
      loadBanners();
    } else {
      showToast(data.message || 'Failed to delete banner.', 'error');
    }
  } catch (err) {
    showToast('Error deleting banner.', 'error');
  }
}

async function toggleBannerActive(id) {
  const b = allBanners.find(x => x.id === id);
  if (!b) return;

  const newStatus = b.is_active === 0 ? 1 : 0;
  try {
    const res = await fetch(`${API_BASE}/admin/banners/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify({ is_active: newStatus })
    });
    const data = await res.json();
    if (data.success) {
      b.is_active = newStatus;
      showToast(newStatus ? 'Banner enabled on homepage.' : 'Banner disabled.', 'info');
      renderBannersList();
      renderPreviewSlider();
    }
  } catch (err) {
    showToast('Failed to update banner status.', 'error');
  }
}

async function moveBanner(index, direction) {
  const targetIndex = index + direction;
  if (targetIndex < 0 || targetIndex >= allBanners.length) return;

  // Swap
  const temp = allBanners[index];
  allBanners[index] = allBanners[targetIndex];
  allBanners[targetIndex] = temp;

  // Update sort_order numbers
  allBanners.forEach((b, i) => { b.sort_order = i + 1; });

  renderBannersList();
  renderPreviewSlider();

  try {
    await fetch(`${API_BASE}/admin/banners/save-all`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify({ banners: allBanners })
    });
    showToast('Banner order saved!', 'success');
  } catch (err) {
    console.warn('Could not save reordered banners:', err);
  }
}

function triggerBulkBannerUpload() {
  if (allBanners.length >= 6) {
    showToast('Maximum 6 banners reached. Please delete an existing banner before uploading more.', 'warning');
    return;
  }
  const fileInput = document.getElementById('bulkBannerFileInput');
  if (fileInput) fileInput.click();
}

// Validate that an image conforms to 2048 x 728 aspect ratio (~2.813)
function validateBannerAspectRatio(fileOrUrl) {
  return new Promise((resolve) => {
    const targetRatio = 2048 / 728; // ~2.8131868
    const tolerance = 0.05; // 5% allowance for rounding (e.g. 2103x748 or 2048x768)

    const img = new Image();
    let objectUrl = null;

    img.onload = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (!width || !height) {
        return resolve({ valid: true });
      }
      const actualRatio = width / height;
      const diff = Math.abs(actualRatio - targetRatio) / targetRatio;
      if (diff <= tolerance) {
        resolve({ valid: true, width, height, ratio: actualRatio });
      } else {
        resolve({
          valid: false,
          width,
          height,
          ratio: actualRatio,
          message: `Only 2048 × 728 aspect ratio is accepted for web view banner. Uploaded image is ${width} × ${height}px.`
        });
      }
    };

    img.onerror = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      resolve({ valid: true }); // Graceful fallback
    };

    if (fileOrUrl instanceof File || fileOrUrl instanceof Blob) {
      objectUrl = URL.createObjectURL(fileOrUrl);
      img.src = objectUrl;
    } else if (typeof fileOrUrl === 'string') {
      img.src = fileOrUrl;
    } else {
      resolve({ valid: true });
    }
  });
}

// Validate that an image conforms to 9:16 portrait aspect ratio (~0.5625)
function validateMobileBannerAspectRatio(fileOrUrl) {
  return new Promise((resolve) => {
    const targetRatio = 9 / 16; // 0.5625 (portrait)
    const tolerance = 0.05; // 5% allowance for rounding (e.g. 1080x1920, 720x1280)

    const img = new Image();
    let objectUrl = null;

    img.onload = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (!width || !height) {
        return resolve({ valid: true });
      }
      const actualRatio = width / height;
      const diff = Math.abs(actualRatio - targetRatio) / targetRatio;
      if (diff <= tolerance) {
        resolve({ valid: true, width, height, ratio: actualRatio });
      } else {
        resolve({
          valid: false,
          width,
          height,
          ratio: actualRatio,
          message: `Only 9:16 portrait aspect ratio is accepted for mobile banner (e.g. 1080 × 1920px). Uploaded image is ${width} × ${height}px.`
        });
      }
    };

    img.onerror = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      resolve({ valid: true }); // Graceful fallback
    };

    if (fileOrUrl instanceof File || fileOrUrl instanceof Blob) {
      objectUrl = URL.createObjectURL(fileOrUrl);
      img.src = objectUrl;
    } else if (typeof fileOrUrl === 'string') {
      img.src = fileOrUrl;
    } else {
      resolve({ valid: true });
    }
  });
}

async function handleBannerFilesUpload(files) {
  if (!files || files.length === 0) return;

  const remainingSlots = 6 - allBanners.length;
  if (remainingSlots <= 0) {
    showToast('Maximum 6 banners reached.', 'warning');
    return;
  }

  const filesToUpload = Array.from(files).slice(0, remainingSlots);
  if (files.length > remainingSlots) {
    showToast(`Only ${remainingSlots} slot(s) available. Uploading first ${remainingSlots} image(s).`, 'info');
  }

  // Strictly enforce 2048 x 728 aspect ratio for web view banners
  const validFiles = [];
  for (const file of filesToUpload) {
    const check = await validateBannerAspectRatio(file);
    if (!check.valid) {
      showToast(`${file.name}: ${check.message}`, 'error');
    } else {
      validFiles.push(file);
    }
  }

  if (validFiles.length === 0) {
    showToast('Upload cancelled: Web view banner requires 2048 × 728 aspect ratio.', 'warning');
    const bulkInput = document.getElementById('bulkBannerFileInput');
    if (bulkInput) bulkInput.value = '';
    const dropInput = document.getElementById('dropzoneFileInput');
    if (dropInput) dropInput.value = '';
    return;
  }

  showToast(`Compressing & uploading ${validFiles.length} banner image(s)...`, 'info');

  try {
    for (let i = 0; i < validFiles.length; i++) {
      const file = validFiles[i];
      const compressed = await fastCompressImage(file, 2048, 0.92);
      const formData = new FormData();
      formData.append('image', compressed);

      const res = await fetch(`${API_BASE}/upload`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${authToken}` },
        body: formData
      });
      const data = await res.json();
      if (data.success && (data.url || data.imageUrl)) {
        const finalUrl = data.url || data.imageUrl;
        const autoTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');

        await fetch(`${API_BASE}/admin/banners`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${authToken}`
          },
          body: JSON.stringify({
            image_url: finalUrl,
            sort_order: allBanners.length + 1
          })
        });
      }
    }

    showToast('All banner images uploaded and added successfully!', 'success');
    loadBanners();
  } catch (err) {
    console.error('Error uploading banner images:', err);
    showToast('Error uploading one or more banner images.', 'error');
    loadBanners();
  } finally {
    const bulkInput = document.getElementById('bulkBannerFileInput');
    if (bulkInput) bulkInput.value = '';
    const dropInput = document.getElementById('dropzoneFileInput');
    if (dropInput) dropInput.value = '';
  }
}

async function uploadSingleBannerImage(input, targetInputId, previewImgId) {
  const file = input.files && input.files[0];
  if (!file) return;

  // Strictly enforce 2048 x 728 aspect ratio for web view desktop banners
  if (targetInputId === 'bannerFormImage') {
    const check = await validateBannerAspectRatio(file);
    if (!check.valid) {
      showToast(check.message, 'error');
      input.value = '';
      return;
    }
  }

  // Strictly enforce 9:16 portrait aspect ratio for mobile banner
  if (targetInputId === 'bannerFormMobileImage') {
    const check = await validateMobileBannerAspectRatio(file);
    if (!check.valid) {
      showToast(check.message, 'error');
      input.value = '';
      return;
    }
  }

  showToast('Compressing & uploading image...', 'info');
  try {
    const maxDim = targetInputId === 'bannerFormMobileImage' ? 1920 : 2048;
    const compressed = await fastCompressImage(file, maxDim, 0.92);
    const formData = new FormData();
    formData.append('image', compressed);

    const res = await fetch(`${API_BASE}/upload`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${authToken}` },
      body: formData
    });
    const data = await res.json();
    if (data.success && (data.url || data.imageUrl)) {
      const finalUrl = data.url || data.imageUrl;
      const targetInput = document.getElementById(targetInputId);
      if (targetInput) targetInput.value = finalUrl;

      if (previewImgId) {
        const preview = document.getElementById(previewImgId);
        const placeholder = document.getElementById('bannerFormPreviewPlaceholder');
        const mobWrap = document.getElementById('bannerFormMobilePreviewWrap');
        if (preview) {
          preview.src = finalUrl;
          preview.style.display = 'block';
        }
        if (placeholder && targetInputId === 'bannerFormImage') placeholder.style.display = 'none';
        if (mobWrap && targetInputId === 'bannerFormMobileImage') mobWrap.style.display = 'flex';
      }
      showToast('Image uploaded successfully!', 'success');
    } else {
      showToast('Failed to upload image.', 'error');
    }
  } catch (err) {
    showToast('Error uploading image.', 'error');
  } finally {
    input.value = '';
  }
}

/* ==========================================================================
   TAB 8: OUR CONTACT DETAILS
   ========================================================================== */
function renderContactPhoneInputs(phones = []) {
  const listEl = document.getElementById('contactPhonesList');
  if (!listEl) return;
  const items = Array.isArray(phones) && phones.length > 0 ? phones : [''];
  listEl.innerHTML = items.map((val, idx) => `
    <div class="contact-phone-row" style="display: flex; gap: 8px; align-items: center;">
      <input type="text" class="contact-phone-input" value="${escapeHtml(val)}" placeholder="+971 43298869" ${idx === 0 ? 'required' : ''} />
      ${items.length > 1 ? `<button type="button" class="btn btn-outline btn-sm" onclick="removeContactPhoneRow(this)" title="Remove phone number" style="flex-shrink: 0; padding: 10px 12px;">&times;</button>` : ''}
    </div>
  `).join('');
}

function getContactPhoneValues() {
  return Array.from(document.querySelectorAll('#contactPhonesList .contact-phone-input'))
    .map(el => el.value.trim())
    .filter(Boolean);
}

function addContactPhoneRow() {
  const current = Array.from(document.querySelectorAll('#contactPhonesList .contact-phone-input')).map(el => el.value);
  current.push('');
  renderContactPhoneInputs(current);
  const inputs = document.querySelectorAll('#contactPhonesList .contact-phone-input');
  if (inputs.length > 0) inputs[inputs.length - 1].focus();
}

function removeContactPhoneRow(btn) {
  const row = btn.closest('.contact-phone-row');
  if (row) row.remove();
  const remaining = Array.from(document.querySelectorAll('#contactPhonesList .contact-phone-input')).map(el => el.value);
  renderContactPhoneInputs(remaining.length > 0 ? remaining : ['']);
}

async function loadContactDetails() {
  try {
    const res = await fetch(`${API_BASE}/admin/contact-details`, {
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    const data = await res.json();
    if (!data.success || !data.contactDetails) {
      showToast(data.message || 'Failed to load contact details.', 'error');
      return;
    }

    const cd = data.contactDetails;
    const whatsappEl = document.getElementById('contactWhatsappNumber');
    const emailEl = document.getElementById('contactEmail');
    const addressEl = document.getElementById('contactAddress');
    const mapUrlEl = document.getElementById('contactMapUrl');
    const hoursEl = document.getElementById('contactWorkingHours');
    const noteEl = document.getElementById('contactWorkingHoursNote');
    const updatedEl = document.getElementById('contactDetailsUpdatedAt');

    const phones = Array.isArray(cd.phones) && cd.phones.length > 0
      ? cd.phones
      : String(cd.phone || '').split(/\r?\n/).map(p => p.trim()).filter(Boolean);
    renderContactPhoneInputs(phones);

    if (whatsappEl) whatsappEl.value = cd.whatsapp_number || '';
    if (emailEl) emailEl.value = cd.email || '';
    if (addressEl) addressEl.value = cd.address || '';
    if (mapUrlEl) mapUrlEl.value = cd.map_url || '';
    if (hoursEl) hoursEl.value = cd.working_hours || '';
    if (noteEl) noteEl.value = cd.working_hours_note || '';
    if (updatedEl) {
      updatedEl.textContent = cd.updated_at
        ? `Last updated: ${new Date(cd.updated_at).toLocaleString()}`
        : '';
    }
  } catch (err) {
    console.error('Error loading contact details:', err);
    showToast('Error loading contact details.', 'error');
  }
}

async function saveContactDetails(e) {
  e.preventDefault();
  const btn = document.getElementById('saveContactDetailsBtn');
  const phones = getContactPhoneValues();
  const payload = {
    phones,
    phone: phones.join('\n'),
    whatsapp_number: document.getElementById('contactWhatsappNumber')?.value.trim() || '',
    email: document.getElementById('contactEmail')?.value.trim() || '',
    address: document.getElementById('contactAddress')?.value.trim() || '',
    map_url: document.getElementById('contactMapUrl')?.value.trim() || '',
    working_hours: document.getElementById('contactWorkingHours')?.value.trim() || '',
    working_hours_note: document.getElementById('contactWorkingHoursNote')?.value.trim() || ''
  };

  if (phones.length === 0 || !payload.whatsapp_number || !payload.email || !payload.address || !payload.working_hours) {
    showToast('Please fill in all required contact fields including Phone and WhatsApp Number.', 'warning');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Saving...';
  }

  try {
    const res = await fetch(`${API_BASE}/admin/contact-details`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authToken}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (data.success) {
      showToast('Contact details updated successfully!', 'success');
      const updatedEl = document.getElementById('contactDetailsUpdatedAt');
      if (updatedEl && data.contactDetails?.updated_at) {
        updatedEl.textContent = `Last updated: ${new Date(data.contactDetails.updated_at).toLocaleString()}`;
      }
    } else {
      showToast(data.message || 'Failed to save contact details.', 'error');
    }
  } catch (err) {
    console.error('Error saving contact details:', err);
    showToast('Error saving contact details.', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Save Contact Details';
    }
  }
}

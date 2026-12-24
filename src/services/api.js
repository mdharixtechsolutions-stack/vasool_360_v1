import axios from 'axios';

// Security: Keep JWT strictly in JS runtime memory — never write raw tokens to localStorage
const TOKEN_KEY = 'vasool360_session_token_v1';
let inMemoryToken = (() => {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
})();
let unauthorizedHandler = null;

export function setAuthToken(token) {
  inMemoryToken = token ? String(token) : '';
  try {
    if (inMemoryToken) sessionStorage.setItem(TOKEN_KEY, inMemoryToken);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // Keep the active in-memory session if browser storage is unavailable.
  }
}

export function getAuthToken() {
  return inMemoryToken;
}

export function clearAuthToken() {
  inMemoryToken = '';
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore unavailable browser storage.
  }
}

export function registerUnauthorizedHandler(fn) {
  unauthorizedHandler = typeof fn === 'function' ? fn : null;
}

const http = axios.create({
  baseURL: '/api',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

http.interceptors.request.use((config) => {
  if (inMemoryToken) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return config;
});

http.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const reqUrl = String(error?.config?.url || '');
    if (status === 401 && !reqUrl.includes('/auth/login') && unauthorizedHandler) {
      clearAuthToken();
      unauthorizedHandler(error?.response?.data?.error || 'Session expired. Please sign in again.');
    }
    return Promise.reject(error);
  }
);

export const api = {
  setAuthToken,
  getAuthToken,
  clearAuthToken,
  registerUnauthorizedHandler,

  async health() {
    const { data } = await http.get('/health');
    return data;
  },

  async getPublicBranches() {
    const { data } = await http.get('/auth/public-branches');
    return data;
  },

  async login(payload) {
    const { data } = await http.post('/auth/login', payload);
    if (data?.token) setAuthToken(data.token);
    return data;
  },

  async me() {
    const { data } = await http.get('/auth/me');
    return data;
  },

  async bootstrap() {
    const { data } = await http.get('/bootstrap');
    return data;
  },

  // Master
  async createBranch(payload) {
    const { data } = await http.post('/master/branches', payload);
    return data;
  },
  async updateBranch(id, updates) {
    const { data } = await http.put(`/master/branches/${encodeURIComponent(id)}`, updates);
    return data;
  },
  async deleteBranch(id) {
    const { data } = await http.delete(`/master/branches/${encodeURIComponent(id)}`);
    return data;
  },

  async createLine(payload) {
    const { data } = await http.post('/master/lines', payload);
    return data;
  },
  async updateLine(id, updates) {
    const { data } = await http.put(`/master/lines/${encodeURIComponent(id)}`, updates);
    return data;
  },
  async deleteLine(id) {
    const { data } = await http.delete(`/master/lines/${encodeURIComponent(id)}`);
    return data;
  },
  async updateRouteOrder(lineId, orderedCustomerIds) {
    const { data } = await http.put(`/master/routes/${encodeURIComponent(lineId)}`, { orderedCustomerIds });
    return data;
  },

  // Line Investments
  async addLineInvestment(payload) {
    const { data } = await http.post('/line-investments', payload);
    return data;
  },
  async deleteLineInvestment(id) {
    const { data } = await http.delete(`/line-investments/${encodeURIComponent(id)}`);
    return data;
  },

  // Customers
  async createCustomer(payload) {
    const { data } = await http.post('/customers', payload);
    return data;
  },
  async updateCustomer(id, updates) {
    const { data } = await http.put(`/customers/${encodeURIComponent(id)}`, updates);
    return data;
  },
  async deleteCustomer(id) {
    const { data } = await http.delete(`/customers/${encodeURIComponent(id)}`);
    return data;
  },

  // Loans
  async getLoans(params = {}) {
    const { data } = await http.get('/loans', { params });
    return data;
  },
  async createLoan(payload) {
    const { data } = await http.post('/loans', payload);
    return data;
  },
  async updateLoan(id, payload) {
    const { data } = await http.put(`/loans/${encodeURIComponent(id)}`, payload);
    return data;
  },
  async deleteLoan(id) {
    const { data } = await http.delete(`/loans/${encodeURIComponent(id)}`);
    return data;
  },
  async addLoanPTP(id, payload) {
    const { data } = await http.post(`/loans/${encodeURIComponent(id)}/ptp`, payload);
    return data;
  },

  // Collections
  async getCollections(params = {}) {
    const { data } = await http.get('/collections', { params });
    return data;
  },
  async recordCollection(payload) {
    const { data } = await http.post('/collections', payload);
    return data;
  },
  async voidCollection(id, payload) {
    const { data } = await http.post(`/collections/${encodeURIComponent(id)}/void`, payload);
    return data;
  },
  async incrementReprint(id) {
    const { data } = await http.post(`/collections/${encodeURIComponent(id)}/reprint`);
    return data;
  },

  // Approvals
  async listApprovals() {
    const { data } = await http.get('/approvals');
    return data;
  },
  async submitLineHandover(payload) {
    const { data } = await http.post('/approvals/line-handover', payload);
    return data;
  },
  async submitSettlement(payload) {
    const { data } = await http.post('/approvals/settlement', payload);
    return data;
  },
  async decideApproval(id, payload) {
    const { data } = await http.post(`/approvals/${encodeURIComponent(id)}/decide`, payload);
    return data;
  },

  // Accounts
  async getAccountView(view = 'daybook', params = {}) {
    const { data } = await http.get(`/accounts/${encodeURIComponent(view)}`, { params });
    return data;
  },
  async createLedger(payload) {
    const { data } = await http.post('/accounts/ledgers', payload);
    return data;
  },
  async createVoucher(payload) {
    const { data } = await http.post('/accounts/vouchers', payload);
    return data;
  },

  // Staff & HR
  async createStaff(payload) {
    const { data } = await http.post('/staff', payload);
    return data;
  },
  async updateStaff(id, updates) {
    const { data } = await http.put(`/staff/${encodeURIComponent(id)}`, updates);
    return data;
  },
  async deleteStaff(id) {
    const { data } = await http.delete(`/staff/${encodeURIComponent(id)}`);
    return data;
  },
  async saveAttendance(payload) {
    const { data } = await http.post('/staff/attendance', payload);
    return data;
  },
  async generateSalarySlip(payload) {
    const { data } = await http.post('/staff/salary', payload);
    return data;
  },

  // Dashboard & Reports
  async getDashboard(params = {}) {
    const { data } = await http.get('/dashboard', { params });
    return data;
  },
  async getReport(type, params = {}) {
    const { data } = await http.get(`/reports/${encodeURIComponent(type)}`, { params });
    return data;
  },

  // Settings
  async updateSettings(section, dataPayload) {
    const { data } = await http.put('/settings', { section, data: dataPayload });
    return data;
  },
  async updateAuditLock(payload) {
    const { data } = await http.put('/settings/audit-lock', payload);
    return data;
  },
};

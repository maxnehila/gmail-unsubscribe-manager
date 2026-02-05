const API_BASE = 'http://localhost:3001';

async function request(endpoint, options = {}) {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    credentials: 'include',
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(error.error || 'Request failed');
  }

  return response.json();
}

export const api = {
  // Auth
  getAuthUrl: () => request('/auth/google', { method: 'POST' }),
  getAuthStatus: () => request('/auth/status'),
  disconnect: () => request('/auth/disconnect', { method: 'POST' }),

  // Scan (legacy - individual subscription scan)
  startScan: (timeRange) => request('/scan/start', {
    method: 'POST',
    body: JSON.stringify({ timeRange }),
  }),
  getScanProgress: () => request('/scan/progress'),
  cancelScan: () => request('/scan/cancel', { method: 'POST' }),

  // Unified Full Scan
  startFullScan: (timeRange) => request('/scan/full/start', {
    method: 'POST',
    body: JSON.stringify({ timeRange }),
  }),
  getFullScanProgress: () => request('/scan/full/progress'),
  cancelFullScan: () => request('/scan/full/cancel', { method: 'POST' }),
  getFullScanResults: () => request('/scan/full/results'),
  getFullScanStatus: () => request('/scan/full/status'),
  clearFullScan: () => request('/scan/full/clear', { method: 'POST' }),

  // Subscriptions
  getSubscriptions: () => request('/subscriptions'),
  keepSenders: (senderIds) => request('/subscriptions/keep', {
    method: 'POST',
    body: JSON.stringify({ senderIds }),
  }),
  unsubscribe: (senderIds) => request('/subscriptions/unsubscribe', {
    method: 'POST',
    body: JSON.stringify({ senderIds }),
  }),
  getUnsubscribeStatus: () => request('/subscriptions/unsubscribe/status'),

  // Emails
  deleteEmails: (senderIds) => request('/emails/delete', {
    method: 'POST',
    body: JSON.stringify({ senderIds }),
  }),
  restoreEmails: () => request('/emails/restore', { method: 'POST' }),

  // Stats
  getStats: () => request('/stats'),

  // Export
  exportCsv: () => `${API_BASE}/export/csv`,

  // Categories
  startCategoryScan: (timeRange) => request('/categories/scan', {
    method: 'POST',
    body: JSON.stringify({ timeRange }),
  }),
  getCategoryScanProgress: () => request('/categories/scan/progress'),
  cancelCategoryScan: () => request('/categories/scan/cancel', { method: 'POST' }),
  getCategoryStats: () => request('/categories/stats'),
  getCategoryEmails: (category, options = {}) => {
    const params = new URLSearchParams();
    if (options.sort) params.set('sort', options.sort);
    if (options.order) params.set('order', options.order);
    if (options.unreadOnly) params.set('unreadOnly', 'true');
    if (options.olderThan) params.set('olderThan', options.olderThan);
    const query = params.toString() ? `?${params.toString()}` : '';
    return request(`/categories/${category}${query}`);
  },
  archiveCategory: (category, options = {}) => request(`/categories/${category}/archive`, {
    method: 'POST',
    body: JSON.stringify(options),
  }),
  deleteCategory: (category, options = {}) => request(`/categories/${category}/delete`, {
    method: 'POST',
    body: JSON.stringify(options),
  }),

  // Senders
  startSenderScan: (timeRange) => request('/senders/scan', {
    method: 'POST',
    body: JSON.stringify({ timeRange }),
  }),
  getSenderScanProgress: () => request('/senders/scan/progress'),
  cancelSenderScan: () => request('/senders/scan/cancel', { method: 'POST' }),
  getSenders: (options = {}) => {
    const params = new URLSearchParams();
    if (options.filter) params.set('filter', options.filter);
    if (options.sort) params.set('sort', options.sort);
    if (options.order) params.set('order', options.order);
    if (options.search) params.set('search', options.search);
    const query = params.toString() ? `?${params.toString()}` : '';
    return request(`/senders${query}`);
  },
  getSender: (email) => request(`/senders/${encodeURIComponent(email)}`),
  getSenderEmails: (email, limit = 50) =>
    request(`/senders/${encodeURIComponent(email)}/emails?limit=${limit}`),
  getSenderInsights: () => request('/senders/insights'),
  deleteSenderEmails: (senderEmails, options = {}) => request('/senders/delete', {
    method: 'POST',
    body: JSON.stringify({ senderEmails, ...options }),
  }),
  blockSenders: (senderEmails) => request('/senders/block', {
    method: 'POST',
    body: JSON.stringify({ senderEmails }),
  }),

  // Inbox Zero
  getInboxStats: () => request('/inbox/stats'),
  previewCleanup: (criteria, limit = 100) => request('/inbox/preview', {
    method: 'POST',
    body: JSON.stringify({ criteria, limit }),
  }),
  startCleanup: (messageIds, criteria) => request('/inbox/cleanup', {
    method: 'POST',
    body: JSON.stringify({ messageIds, criteria }),
  }),
  getCleanupProgress: () => request('/inbox/cleanup/progress'),
  cancelCleanup: () => request('/inbox/cleanup/cancel', { method: 'POST' }),
  getCleanupHistory: () => request('/inbox/history'),
  undoCleanup: (id) => request(`/inbox/undo/${id}`, { method: 'POST' }),
  getQuickActionPreview: (action) => request(`/inbox/quick-action/${action}`),

  // Dashboard
  getLifetimeStats: () => request('/dashboard/lifetime-stats'),
  getSessionStats: () => request('/dashboard/session-stats'),
  getQuickActions: () => request('/dashboard/quick-actions'),
  getActivityFeed: (limit = 20) => request(`/dashboard/activity?limit=${limit}`),
  recordActivity: (activity) => request('/dashboard/activity', {
    method: 'POST',
    body: JSON.stringify(activity),
  }),
  resetSession: () => request('/dashboard/reset-session', { method: 'POST' }),

  // Export
  exportFullCsv: () => `${API_BASE}/export/csv`,
};

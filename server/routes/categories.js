import { Router } from 'express';
import { CategoryScanner } from '../services/categoryScanner.js';
import { getCategoryDisplayInfo, CATEGORIES } from '../services/smartCategorizer.js';
import { getGmailClient } from '../services/gmail.js';
import { store } from '../index.js';

const router = Router();

let currentScanner = null;

// Helper to ensure store.categories is initialized (handles circular dependency)
function ensureCategories() {
  if (!store.categories) {
    store.categories = {
      emailsByCategory: {},
      stats: {},
      scanProgress: null
    };
  }
  return store.categories;
}

// Start category scan
router.post('/scan', async (req, res) => {
  if (!store.tokens) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { timeRange = 'all' } = req.body;
  const categories = ensureCategories();

  categories.scanProgress = {
    status: 'starting',
    processed: 0,
    total: 0,
    message: 'Initializing category scan...'
  };

  currentScanner = new CategoryScanner(store.tokens, (progress) => {
    categories.scanProgress = progress;
  });

  res.json({ message: 'Category scan started' });

  try {
    const result = await currentScanner.scan(timeRange);
    if (result) {
      categories.emailsByCategory = result.emailsByCategory;
      categories.stats = result.stats;
    }
  } catch (error) {
    categories.scanProgress = {
      status: 'error',
      message: error.message
    };
  } finally {
    currentScanner = null;
  }
});

// Get scan progress
router.get('/scan/progress', (req, res) => {
  res.json(ensureCategories().scanProgress || { status: 'idle' });
});

// Cancel scan
router.post('/scan/cancel', (req, res) => {
  if (currentScanner) {
    currentScanner.cancel();
    res.json({ message: 'Scan cancelled' });
  } else {
    res.json({ message: 'No scan in progress' });
  }
});

// Get category stats
router.get('/stats', (req, res) => {
  const stats = ensureCategories().stats || {};
  const enrichedStats = {};

  for (const category of CATEGORIES) {
    const catStats = stats[category] || { count: 0, sizeBytes: 0, unreadCount: 0 };
    const displayInfo = getCategoryDisplayInfo(category);
    enrichedStats[category] = {
      ...catStats,
      ...displayInfo
    };
  }

  enrichedStats.total = stats.total || { count: 0, sizeBytes: 0, unreadCount: 0 };

  res.json(enrichedStats);
});

// Get emails for a specific category
router.get('/:category', (req, res) => {
  const { category } = req.params;
  const { sort = 'date', order = 'desc', unreadOnly = 'false', olderThan } = req.query;

  if (!CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'Invalid category' });
  }

  const categories = ensureCategories();
  let emails = categories.emailsByCategory[category] || [];

  // Filter by unread
  if (unreadOnly === 'true') {
    emails = emails.filter(e => e.isUnread);
  }

  // Filter by age
  if (olderThan) {
    const days = parseInt(olderThan, 10);
    if (!isNaN(days)) {
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      emails = emails.filter(e => new Date(e.date) < cutoff);
    }
  }

  // Sort
  emails = [...emails].sort((a, b) => {
    let aVal = a[sort];
    let bVal = b[sort];

    if (sort === 'date') {
      aVal = new Date(aVal || 0).getTime();
      bVal = new Date(bVal || 0).getTime();
    } else if (sort === 'sizeEstimate') {
      aVal = aVal || 0;
      bVal = bVal || 0;
    } else {
      aVal = (aVal || '').toLowerCase();
      bVal = (bVal || '').toLowerCase();
    }

    if (order === 'desc') {
      return bVal > aVal ? 1 : bVal < aVal ? -1 : 0;
    }
    return aVal > bVal ? 1 : aVal < bVal ? -1 : 0;
  });

  const displayInfo = getCategoryDisplayInfo(category);

  res.json({
    category,
    displayInfo,
    emails,
    total: emails.length,
    totalSize: emails.reduce((sum, e) => sum + e.sizeEstimate, 0),
    unreadCount: emails.filter(e => e.isUnread).length
  });
});

// Archive emails in a category
router.post('/:category/archive', async (req, res) => {
  if (!store.tokens) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { category } = req.params;
  const { olderThanDays, unreadOnly = false, messageIds } = req.body;

  if (!CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'Invalid category' });
  }

  const categories = ensureCategories();
  let emails = categories.emailsByCategory[category] || [];

  // Filter emails based on criteria
  if (messageIds && Array.isArray(messageIds)) {
    emails = emails.filter(e => messageIds.includes(e.id));
  } else {
    if (unreadOnly) {
      emails = emails.filter(e => e.isUnread);
    }
    if (olderThanDays) {
      const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);
      emails = emails.filter(e => new Date(e.date) < cutoff);
    }
  }

  if (emails.length === 0) {
    return res.json({ archived: 0, message: 'No emails to archive' });
  }

  const gmail = getGmailClient(store.tokens);
  const ids = emails.map(e => e.id);
  let archived = 0;

  // Archive in batches (remove INBOX label)
  const batchSize = 100;
  for (let i = 0; i < ids.length; i += batchSize) {
    const batch = ids.slice(i, i + batchSize);
    try {
      await gmail.users.messages.batchModify({
        userId: 'me',
        requestBody: {
          ids: batch,
          removeLabelIds: ['INBOX']
        }
      });
      archived += batch.length;
    } catch (error) {
      console.error('Archive batch error:', error.message);
    }
  }

  // Remove archived emails from category store
  categories.emailsByCategory[category] =
    (categories.emailsByCategory[category] || []).filter(e => !ids.includes(e.id));

  // Update stats
  updateCategoryStats();

  res.json({
    archived,
    message: `Archived ${archived} emails from ${category}`
  });
});

// Delete emails in a category
router.post('/:category/delete', async (req, res) => {
  if (!store.tokens) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { category } = req.params;
  const { olderThanDays, unreadOnly = false, messageIds, confirmProtected = false } = req.body;

  if (!CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'Invalid category' });
  }

  // Check if this is a protected category
  const displayInfo = getCategoryDisplayInfo(category);
  if (displayInfo.protected && !confirmProtected) {
    return res.status(400).json({
      error: 'protected_category',
      message: displayInfo.warningMessage,
      requiresConfirmation: true
    });
  }

  const categories = ensureCategories();
  let emails = categories.emailsByCategory[category] || [];

  // Filter emails based on criteria
  if (messageIds && Array.isArray(messageIds)) {
    emails = emails.filter(e => messageIds.includes(e.id));
  } else {
    if (unreadOnly) {
      emails = emails.filter(e => e.isUnread);
    }
    if (olderThanDays) {
      const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);
      emails = emails.filter(e => new Date(e.date) < cutoff);
    }
  }

  if (emails.length === 0) {
    return res.json({ deleted: 0, message: 'No emails to delete' });
  }

  // Check for protected emails
  const protectedEmails = emails.filter(e => e.isProtected);
  if (protectedEmails.length > 0 && !confirmProtected) {
    return res.status(400).json({
      error: 'protected_emails',
      message: `${protectedEmails.length} emails are from protected senders (banks, etc.)`,
      protectedCount: protectedEmails.length,
      requiresConfirmation: true
    });
  }

  const gmail = getGmailClient(store.tokens);
  const ids = emails.map(e => e.id);
  let deleted = 0;

  // Move to trash in batches
  const batchSize = 100;
  for (let i = 0; i < ids.length; i += batchSize) {
    const batch = ids.slice(i, i + batchSize);
    try {
      await gmail.users.messages.batchModify({
        userId: 'me',
        requestBody: {
          ids: batch,
          addLabelIds: ['TRASH']
        }
      });
      deleted += batch.length;
    } catch (error) {
      console.error('Delete batch error:', error.message);
    }
  }

  // Store for undo
  store.deletedMessageIds = ids;
  store.deletedAt = Date.now();

  // Remove deleted emails from category store
  categories.emailsByCategory[category] =
    (categories.emailsByCategory[category] || []).filter(e => !ids.includes(e.id));

  // Update stats
  updateCategoryStats();

  res.json({
    deleted,
    message: `Moved ${deleted} emails to trash from ${category}`,
    canUndo: true,
    undoExpiresIn: 30000
  });
});

// Helper to update stats after modifications
function updateCategoryStats() {
  const categories = ensureCategories();
  const stats = {};
  let totalEmails = 0;
  let totalSize = 0;
  let totalUnread = 0;

  for (const category of CATEGORIES) {
    const emails = categories.emailsByCategory[category] || [];
    const categorySize = emails.reduce((sum, e) => sum + e.sizeEstimate, 0);
    const categoryUnread = emails.filter(e => e.isUnread).length;

    stats[category] = {
      count: emails.length,
      sizeBytes: categorySize,
      unreadCount: categoryUnread
    };

    totalEmails += emails.length;
    totalSize += categorySize;
    totalUnread += categoryUnread;
  }

  stats.total = {
    count: totalEmails,
    sizeBytes: totalSize,
    unreadCount: totalUnread
  };

  categories.stats = stats;
}

export default router;

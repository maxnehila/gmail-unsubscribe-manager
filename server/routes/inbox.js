import { Router } from 'express';
import { InboxZeroService } from '../services/InboxZeroService.js';
import { store } from '../index.js';

const router = Router();

let currentCleanup = null;
let cleanupProgress = null;
let cleanupHistory = [];

// Helper to ensure inbox store is initialized
function ensureInbox() {
  if (!store.inbox) {
    store.inbox = {
      stats: null,
      quickActionStats: null,
      cleanupProgress: null,
      history: []
    };
  }
  return store.inbox;
}

// GET /inbox/stats - Get inbox statistics
router.get('/stats', async (req, res) => {
  if (!store.tokens) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    const service = new InboxZeroService(store.tokens);
    const [stats, quickActions] = await Promise.all([
      service.getInboxStats(),
      service.getQuickActionStats()
    ]);

    const inbox = ensureInbox();
    inbox.stats = stats;
    inbox.quickActionStats = quickActions;

    res.json({
      ...stats,
      quickActions
    });
  } catch (error) {
    console.error('Inbox stats error:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST /inbox/preview - Preview emails matching cleanup criteria
router.post('/preview', async (req, res) => {
  if (!store.tokens) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { criteria, limit = 100 } = req.body;

  if (!criteria) {
    return res.status(400).json({ error: 'Criteria required' });
  }

  try {
    const service = new InboxZeroService(store.tokens);
    const preview = await service.previewCleanup(criteria, limit);
    res.json(preview);
  } catch (error) {
    console.error('Preview error:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST /inbox/cleanup - Start a cleanup operation
router.post('/cleanup', async (req, res) => {
  if (!store.tokens) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { messageIds, criteria } = req.body;

  if (!messageIds || !Array.isArray(messageIds) || messageIds.length === 0) {
    return res.status(400).json({ error: 'messageIds array required' });
  }

  const cleanupId = `cleanup_${Date.now()}`;
  const inbox = ensureInbox();

  inbox.cleanupProgress = {
    status: 'starting',
    cleanupId,
    processed: 0,
    total: messageIds.length,
    deleted: 0,
    reclaimedStorage: 0,
    message: 'Initializing cleanup...'
  };

  currentCleanup = new InboxZeroService(store.tokens, (progress) => {
    inbox.cleanupProgress = progress;
    cleanupProgress = progress;
  });

  res.json({
    message: 'Cleanup started',
    cleanupId,
    total: messageIds.length
  });

  // Execute cleanup asynchronously
  try {
    const result = await currentCleanup.executeCleanup(messageIds, cleanupId);

    // Store in history
    if (result.deleted > 0) {
      inbox.history.unshift({
        id: cleanupId,
        deletedCount: result.deleted,
        reclaimedStorage: result.reclaimedStorage,
        timestamp: Date.now(),
        expiresAt: result.undoExpiresAt,
        criteria,
        messageIds: messageIds.slice(0, result.deleted)
      });

      // Keep only last 10 cleanups
      if (inbox.history.length > 10) {
        inbox.history = inbox.history.slice(0, 10);
      }
    }
  } catch (error) {
    inbox.cleanupProgress = {
      status: 'error',
      cleanupId,
      message: error.message
    };
  } finally {
    currentCleanup = null;
  }
});

// GET /inbox/cleanup/progress - Get cleanup progress (supports polling)
router.get('/cleanup/progress', (req, res) => {
  const inbox = ensureInbox();
  res.json(inbox.cleanupProgress || { status: 'idle' });
});

// POST /inbox/cleanup/cancel - Cancel ongoing cleanup
router.post('/cleanup/cancel', (req, res) => {
  if (currentCleanup) {
    currentCleanup.cancel();
    res.json({ message: 'Cleanup cancellation requested' });
  } else {
    res.json({ message: 'No cleanup in progress' });
  }
});

// GET /inbox/history - Get cleanup history
router.get('/history', (req, res) => {
  const inbox = ensureInbox();
  const now = Date.now();

  // Mark expired entries
  const history = inbox.history.map(entry => ({
    ...entry,
    canUndo: entry.expiresAt > now,
    undoTimeRemaining: Math.max(0, entry.expiresAt - now)
  }));

  res.json({ history });
});

// POST /inbox/undo/:id - Undo a cleanup operation
router.post('/undo/:id', async (req, res) => {
  if (!store.tokens) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { id } = req.params;
  const inbox = ensureInbox();
  const entry = inbox.history.find(h => h.id === id);

  if (!entry) {
    return res.status(404).json({ error: 'Cleanup not found in history' });
  }

  if (Date.now() > entry.expiresAt) {
    return res.status(400).json({ error: 'Undo window expired' });
  }

  try {
    const service = new InboxZeroService(store.tokens);
    const result = await service.undoCleanup(id);

    if (result.success) {
      // Remove from history
      inbox.history = inbox.history.filter(h => h.id !== id);
    }

    res.json(result);
  } catch (error) {
    console.error('Undo error:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /inbox/quick-action/:action - Get count for a specific quick action
router.get('/quick-action/:action', async (req, res) => {
  if (!store.tokens) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { action } = req.params;
  const now = new Date();

  const actionQueries = {
    'older-than-2yr': `in:inbox before:${new Date(now - 730 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}`,
    'older-than-1yr': `in:inbox before:${new Date(now - 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}`,
    'older-than-6mo': `in:inbox before:${new Date(now - 180 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}`,
    'unread-older-than-90d': `in:inbox is:unread before:${new Date(now - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}`,
    'large-attachments': `in:inbox larger:10M has:attachment`,
    'old-large-attachments': `in:inbox before:${new Date(now - 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]} larger:5M has:attachment`
  };

  const query = actionQueries[action];
  if (!query) {
    return res.status(400).json({ error: 'Invalid action' });
  }

  try {
    const service = new InboxZeroService(store.tokens);
    const preview = await service.previewCleanup({ customQuery: query }, 500);
    res.json({
      action,
      count: preview.totalCount,
      emails: preview.emails,
      totalSize: preview.totalSize
    });
  } catch (error) {
    console.error('Quick action error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;

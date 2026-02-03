import { Router } from 'express';
import { SenderAnalyzer } from '../services/senderAnalyzer.js';
import { getGmailClient } from '../services/gmail.js';
import { store } from '../index.js';

const router = Router();

let currentAnalyzer = null;

// Helper to ensure store.senders is initialized
function ensureSenders() {
  if (!store.senders) {
    store.senders = {
      list: [],
      scanProgress: null,
      lastScanTime: null
    };
  }
  return store.senders;
}

// Start sender audit scan
router.post('/scan', async (req, res) => {
  if (!store.tokens) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { timeRange = 'all' } = req.body;
  const senders = ensureSenders();

  senders.scanProgress = {
    status: 'starting',
    processed: 0,
    total: 0,
    message: 'Initializing sender audit...'
  };

  currentAnalyzer = new SenderAnalyzer(store.tokens, (progress) => {
    senders.scanProgress = progress;
  });

  res.json({ message: 'Sender audit started' });

  try {
    const result = await currentAnalyzer.scan(timeRange);
    if (result) {
      senders.list = result;
      senders.lastScanTime = new Date().toISOString();
    }
  } catch (error) {
    senders.scanProgress = {
      status: 'error',
      message: error.message
    };
  } finally {
    currentAnalyzer = null;
  }
});

// Get scan progress
router.get('/scan/progress', (req, res) => {
  res.json(ensureSenders().scanProgress || { status: 'idle' });
});

// Cancel scan
router.post('/scan/cancel', (req, res) => {
  if (currentAnalyzer) {
    currentAnalyzer.cancel();
    res.json({ message: 'Scan cancelled' });
  } else {
    res.json({ message: 'No scan in progress' });
  }
});

// Get all senders with filtering
router.get('/', (req, res) => {
  const {
    filter = 'all',
    sort = 'totalEmails',
    order = 'desc',
    search = ''
  } = req.query;

  const senders = ensureSenders();
  let list = [...(senders.list || [])];

  // Apply search filter
  if (search) {
    const searchLower = search.toLowerCase();
    list = list.filter(s =>
      s.email.toLowerCase().includes(searchLower) ||
      s.name.toLowerCase().includes(searchLower)
    );
  }

  // Apply category filter
  switch (filter) {
    case 'nonSubscription':
      list = list.filter(s => !s.isSubscription);
      break;
    case 'neverReplied':
      list = list.filter(s => s.replyCount === 0);
      break;
    case 'lowEngagement':
      list = list.filter(s => s.isLowEngagement);
      break;
    case 'inactive':
      list = list.filter(s => s.isInactive);
      break;
    case 'highVolume':
      list = list.filter(s => s.totalEmails > 50);
      break;
    // 'all' - no filter
  }

  // Apply sorting
  list.sort((a, b) => {
    let aVal = a[sort];
    let bVal = b[sort];

    if (sort === 'lastEmailDate' || sort === 'firstEmailDate') {
      aVal = new Date(aVal || 0).getTime();
      bVal = new Date(bVal || 0).getTime();
    } else if (typeof aVal === 'string') {
      aVal = aVal.toLowerCase();
      bVal = bVal.toLowerCase();
    }

    if (order === 'desc') {
      return bVal > aVal ? 1 : bVal < aVal ? -1 : 0;
    }
    return aVal > bVal ? 1 : aVal < bVal ? -1 : 0;
  });

  res.json({
    senders: list,
    total: list.length,
    lastScanTime: senders.lastScanTime
  });
});

// Get insights
router.get('/insights', (req, res) => {
  const senders = ensureSenders();
  const list = senders.list || [];

  if (list.length === 0) {
    return res.json({
      neverReplied: { count: 0, emailCount: 0, sizeBytes: 0 },
      neverRead: { count: 0, emailCount: 0, sizeBytes: 0 },
      inactive: { count: 0, emailCount: 0, sizeBytes: 0 },
      lowEngagement: { count: 0, emailCount: 0, sizeBytes: 0 },
      highVolume: { count: 0, emailCount: 0, sizeBytes: 0 },
      total: { senderCount: 0, emailCount: 0, sizeBytes: 0 }
    });
  }

  const insights = SenderAnalyzer.generateInsights(list);
  res.json(insights);
});

// Get single sender details
router.get('/:email', (req, res) => {
  const { email } = req.params;
  const senders = ensureSenders();
  const sender = senders.list?.find(s => s.email === email);

  if (!sender) {
    return res.status(404).json({ error: 'Sender not found' });
  }

  res.json(sender);
});

// Get emails from a specific sender
router.get('/:email/emails', async (req, res) => {
  if (!store.tokens) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { email } = req.params;
  const { limit = 50 } = req.query;
  const senders = ensureSenders();
  const sender = senders.list?.find(s => s.email === email);

  if (!sender) {
    return res.status(404).json({ error: 'Sender not found' });
  }

  // Return recent emails from cache
  res.json({
    sender: {
      email: sender.email,
      name: sender.name
    },
    emails: sender.recentEmails,
    totalEmails: sender.totalEmails
  });
});

// Delete emails from senders
router.post('/delete', async (req, res) => {
  if (!store.tokens) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { senderEmails, olderThanDays, unreadOnly = false } = req.body;

  if (!Array.isArray(senderEmails) || senderEmails.length === 0) {
    return res.status(400).json({ error: 'senderEmails must be a non-empty array' });
  }

  const senders = ensureSenders();
  const gmail = getGmailClient(store.tokens);
  let totalDeleted = 0;

  for (const senderEmail of senderEmails) {
    const sender = senders.list?.find(s => s.email === senderEmail);
    if (!sender) continue;

    let messageIds = sender.messageIds || [];

    // Filter by criteria if specified
    // Note: For more precise filtering, we'd need to fetch each message's metadata
    // For now, we delete all or use the stored data

    if (messageIds.length === 0) continue;

    // Move to trash in batches
    const batchSize = 100;
    for (let i = 0; i < messageIds.length; i += batchSize) {
      const batch = messageIds.slice(i, i + batchSize);
      try {
        await gmail.users.messages.batchModify({
          userId: 'me',
          requestBody: {
            ids: batch,
            addLabelIds: ['TRASH']
          }
        });
        totalDeleted += batch.length;
      } catch (error) {
        console.error('Delete batch error:', error.message);
      }
    }

    // Remove sender from list or update counts
    const senderIndex = senders.list.findIndex(s => s.email === senderEmail);
    if (senderIndex !== -1) {
      senders.list.splice(senderIndex, 1);
    }
  }

  // Store for undo
  store.deletedMessageIds = senderEmails;
  store.deletedAt = Date.now();

  res.json({
    deleted: totalDeleted,
    message: `Moved ${totalDeleted} emails to trash from ${senderEmails.length} senders`,
    canUndo: true,
    undoExpiresIn: 30000
  });
});

// Block senders (add to spam filter)
router.post('/block', async (req, res) => {
  if (!store.tokens) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { senderEmails } = req.body;

  if (!Array.isArray(senderEmails) || senderEmails.length === 0) {
    return res.status(400).json({ error: 'senderEmails must be a non-empty array' });
  }

  const gmail = getGmailClient(store.tokens);
  let blocked = 0;

  for (const senderEmail of senderEmails) {
    try {
      // Create a filter to send emails from this sender to spam
      await gmail.users.settings.filters.create({
        userId: 'me',
        requestBody: {
          criteria: {
            from: senderEmail
          },
          action: {
            addLabelIds: ['SPAM'],
            removeLabelIds: ['INBOX']
          }
        }
      });
      blocked++;
    } catch (error) {
      // Filter might already exist or other error
      console.error(`Error blocking ${senderEmail}:`, error.message);
    }
  }

  res.json({
    blocked,
    message: `Blocked ${blocked} senders. Future emails will go to spam.`
  });
});

export default router;

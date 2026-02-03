import { Router } from 'express';
import { Unsubscriber } from '../services/unsubscriber.js';
import { store } from '../index.js';

const router = Router();

// Delete emails from senders
router.post('/delete', async (req, res) => {
  if (!store.tokens) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { senderIds } = req.body;

  if (!Array.isArray(senderIds)) {
    return res.status(400).json({ error: 'senderIds must be an array' });
  }

  // Collect all message IDs to delete
  const messageIds = [];
  for (const id of senderIds) {
    const sub = store.subscriptions.find(s => s.id === id);
    if (sub && sub.messageIds) {
      messageIds.push(...sub.messageIds);
    }
  }

  if (messageIds.length === 0) {
    return res.json({ deleted: 0, message: 'No emails to delete' });
  }

  const unsubscriber = new Unsubscriber(store.tokens);
  const deleted = await unsubscriber.deleteEmails(messageIds);

  // Store for undo capability
  store.deletedMessageIds = messageIds;
  store.deletedAt = Date.now();

  // Update subscription statuses
  for (const id of senderIds) {
    const sub = store.subscriptions.find(s => s.id === id);
    if (sub) {
      sub.status = 'deleted';
    }
  }

  res.json({
    deleted,
    total: messageIds.length,
    message: `Moved ${deleted} emails to trash`,
    canUndo: true,
    undoExpiresIn: 30000 // 30 seconds
  });
});

// Restore deleted emails (undo)
router.post('/restore', async (req, res) => {
  if (!store.tokens) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  // Check if undo is still available (30 second window)
  if (!store.deletedMessageIds || store.deletedMessageIds.length === 0) {
    return res.status(400).json({ error: 'Nothing to restore' });
  }

  const elapsed = Date.now() - store.deletedAt;
  if (elapsed > 30000) {
    return res.status(400).json({ error: 'Undo window expired' });
  }

  const unsubscriber = new Unsubscriber(store.tokens);
  const restored = await unsubscriber.restoreEmails(store.deletedMessageIds);

  // Clear undo state
  store.deletedMessageIds = [];
  store.deletedAt = null;

  res.json({
    restored,
    message: `Restored ${restored} emails from trash`
  });
});

export default router;

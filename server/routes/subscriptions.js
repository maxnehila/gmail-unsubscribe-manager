import { Router } from 'express';
import { Unsubscriber } from '../services/unsubscriber.js';
import { store } from '../index.js';

const router = Router();

// Get all subscriptions
router.get('/', (req, res) => {
  res.json(store.subscriptions);
});

// Mark senders as kept/protected
router.post('/keep', (req, res) => {
  const { senderIds } = req.body;

  if (!Array.isArray(senderIds)) {
    return res.status(400).json({ error: 'senderIds must be an array' });
  }

  let updated = 0;
  for (const id of senderIds) {
    const sub = store.subscriptions.find(s => s.id === id);
    if (sub) {
      sub.status = 'keep';
      updated++;
    }
  }

  res.json({ updated });
});

// Unsubscribe from senders
router.post('/unsubscribe', async (req, res) => {
  if (!store.tokens) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { senderIds } = req.body;

  if (!Array.isArray(senderIds)) {
    return res.status(400).json({ error: 'senderIds must be an array' });
  }

  const unsubscriber = new Unsubscriber(store.tokens);
  const results = [];

  for (const id of senderIds) {
    const sub = store.subscriptions.find(s => s.id === id);
    if (!sub) continue;

    // Update status
    store.unsubscribeStatuses.set(id, { status: 'in_progress' });

    const result = await unsubscriber.unsubscribe(sub);

    const status = result.success ? 'success' :
      result.method === 'manual' ? 'manual_required' : 'failed';

    store.unsubscribeStatuses.set(id, {
      status,
      method: result.method,
      url: result.url,
      message: result.message
    });

    sub.status = status === 'success' ? 'unsubscribed' : status;

    results.push({
      id,
      senderEmail: sub.senderEmail,
      ...result
    });
  }

  res.json({ results });
});

// Get unsubscribe status
router.get('/unsubscribe/status', (req, res) => {
  const statuses = {};
  for (const [id, status] of store.unsubscribeStatuses) {
    statuses[id] = status;
  }
  res.json(statuses);
});

export default router;

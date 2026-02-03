import { Router } from 'express';
import { Scanner } from '../services/scanner.js';
import { store } from '../index.js';

const router = Router();

let currentScanner = null;

// Start scan
router.post('/start', async (req, res) => {
  if (!store.tokens) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  const { timeRange = 'all' } = req.body;

  // Initialize progress
  store.scanProgress = {
    status: 'starting',
    processed: 0,
    total: 0,
    message: 'Initializing scan...'
  };

  // Start scan asynchronously
  currentScanner = new Scanner(store.tokens, (progress) => {
    store.scanProgress = progress;
  });

  res.json({ message: 'Scan started' });

  try {
    const subscriptions = await currentScanner.scan(timeRange);
    if (subscriptions) {
      store.subscriptions = subscriptions;
    }
  } catch (error) {
    store.scanProgress = {
      status: 'error',
      message: error.message
    };
  } finally {
    currentScanner = null;
  }
});

// Get scan progress
router.get('/progress', (req, res) => {
  res.json(store.scanProgress || { status: 'idle' });
});

// Cancel scan
router.post('/cancel', (req, res) => {
  if (currentScanner) {
    currentScanner.cancel();
    res.json({ message: 'Scan cancelled' });
  } else {
    res.json({ message: 'No scan in progress' });
  }
});

export default router;

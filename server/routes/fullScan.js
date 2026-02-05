import { Router } from 'express';
import { UnifiedScanner } from '../services/unifiedScanner.js';
import { store } from '../index.js';

const router = Router();

let currentScanner = null;

// Initialize fullScan store structure if needed
function ensureFullScanStore() {
  if (!store.fullScan) {
    store.fullScan = {
      progress: null,
      results: null,
      lastScanTime: null,
      timeRange: null
    };
  }
}

/**
 * Start a full unified scan
 * POST /scan/full/start
 */
router.post('/start', async (req, res) => {
  if (!store.tokens) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  ensureFullScanStore();

  if (currentScanner) {
    return res.status(409).json({ error: 'Scan already in progress' });
  }

  const { timeRange = 'all' } = req.body;

  // Initialize progress
  store.fullScan.progress = {
    status: 'starting',
    phase: 'initializing',
    processed: 0,
    total: 0,
    message: 'Initializing unified scan...',
    subscriptions: { status: 'pending' },
    categories: { status: 'pending' },
    senders: { status: 'pending' },
    inbox: { status: 'pending' }
  };

  store.fullScan.timeRange = timeRange;

  // Start scan asynchronously
  currentScanner = new UnifiedScanner(store.tokens, (progress) => {
    store.fullScan.progress = progress;

    // When complete, store results
    if (progress.status === 'complete' && progress.result) {
      store.fullScan.results = progress.result;
      store.fullScan.lastScanTime = new Date().toISOString();

      // Also update individual stores for backward compatibility
      store.subscriptions = progress.result.subscriptions;
      store.categories = {
        emailsByCategory: progress.result.categories.emailsByCategory,
        stats: progress.result.categories.stats,
        scanProgress: { status: 'complete' }
      };
      if (!store.senders) {
        store.senders = {};
      }
      store.senders.list = progress.result.senders;
      store.senders.scanProgress = { status: 'complete' };
      store.senders.lastScanTime = progress.result.meta.scanTime;
    }
  });

  res.json({ message: 'Unified scan started', timeRange });

  try {
    await currentScanner.scan(timeRange);
  } catch (error) {
    store.fullScan.progress = {
      status: 'error',
      message: error.message
    };
  } finally {
    currentScanner = null;
  }
});

/**
 * Get scan progress
 * GET /scan/full/progress
 */
router.get('/progress', (req, res) => {
  ensureFullScanStore();
  res.json(store.fullScan.progress || { status: 'idle' });
});

/**
 * Cancel the current scan
 * POST /scan/full/cancel
 */
router.post('/cancel', (req, res) => {
  if (currentScanner) {
    currentScanner.cancel();
    res.json({ message: 'Scan cancelled' });
  } else {
    res.json({ message: 'No scan in progress' });
  }
});

/**
 * Get the last scan results
 * GET /scan/full/results
 */
router.get('/results', (req, res) => {
  ensureFullScanStore();

  if (!store.fullScan.results) {
    return res.status(404).json({ error: 'No scan results available. Run a scan first.' });
  }

  res.json({
    results: store.fullScan.results,
    lastScanTime: store.fullScan.lastScanTime,
    timeRange: store.fullScan.timeRange
  });
});

/**
 * Get scan status (whether data is available and when it was last updated)
 * GET /scan/full/status
 */
router.get('/status', (req, res) => {
  ensureFullScanStore();

  const hasResults = !!store.fullScan.results;
  const isScanning = currentScanner !== null;

  res.json({
    hasResults,
    isScanning,
    lastScanTime: store.fullScan.lastScanTime,
    timeRange: store.fullScan.timeRange,
    stats: hasResults ? store.fullScan.results.meta?.stats : null
  });
});

/**
 * Clear scan results (e.g., on disconnect)
 * POST /scan/full/clear
 */
router.post('/clear', (req, res) => {
  ensureFullScanStore();

  if (currentScanner) {
    currentScanner.cancel();
    currentScanner = null;
  }

  store.fullScan = {
    progress: null,
    results: null,
    lastScanTime: null,
    timeRange: null
  };

  res.json({ message: 'Scan results cleared' });
});

export default router;

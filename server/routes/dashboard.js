import { Router } from 'express';
import { DashboardService, generateExportData, exportDataToCsv } from '../services/DashboardService.js';
import { store } from '../index.js';

const router = Router();

// Helper to get dashboard service
function getDashboardService() {
  return new DashboardService(store);
}

// GET /dashboard/lifetime-stats - Get lifetime statistics
router.get('/lifetime-stats', (req, res) => {
  try {
    const service = getDashboardService();
    const stats = service.getLifetimeStats();
    res.json(stats);
  } catch (error) {
    console.error('Lifetime stats error:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /dashboard/session-stats - Get session statistics
router.get('/session-stats', (req, res) => {
  try {
    const service = getDashboardService();
    const stats = service.getSessionStats();
    res.json(stats);
  } catch (error) {
    console.error('Session stats error:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /dashboard/quick-actions - Get quick action cards
router.get('/quick-actions', async (req, res) => {
  try {
    const service = getDashboardService();
    const quickActions = await service.getQuickActions();
    res.json({ quickActions });
  } catch (error) {
    console.error('Quick actions error:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /dashboard/activity - Get activity feed
router.get('/activity', (req, res) => {
  try {
    const { limit = 20 } = req.query;
    const service = getDashboardService();
    const activities = service.getActivityFeed(parseInt(limit, 10));
    res.json({ activities });
  } catch (error) {
    console.error('Activity feed error:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST /dashboard/activity - Record a new activity
router.post('/activity', (req, res) => {
  try {
    const { type, description, emailsAffected, storageReclaimed, undoId, undoExpiresAt } = req.body;

    const service = getDashboardService();
    const activity = service.recordActivity({
      type,
      description,
      emailsAffected,
      storageReclaimed,
      undoId,
      undoExpiresAt
    });

    res.json(activity);
  } catch (error) {
    console.error('Record activity error:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST /dashboard/reset-session - Reset session stats
router.post('/reset-session', (req, res) => {
  try {
    const service = getDashboardService();
    service.resetSessionStats();
    res.json({ message: 'Session reset' });
  } catch (error) {
    console.error('Reset session error:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /dashboard/export/full - Get comprehensive CSV export
router.get('/export/full', (req, res) => {
  try {
    const sections = generateExportData(store);
    const csv = exportDataToCsv(sections);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=gmail-manager-export.csv');
    res.send(csv);
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;

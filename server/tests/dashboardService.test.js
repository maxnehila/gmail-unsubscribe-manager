import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  DashboardService,
  formatBytes,
  generateExportData,
  exportDataToCsv
} from '../services/DashboardService.js';

describe('formatBytes', () => {
  it('should return "0 B" for 0 bytes', () => {
    expect(formatBytes(0)).toBe('0 B');
  });

  it('should format bytes correctly', () => {
    expect(formatBytes(500)).toBe('500 B');
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
  });

  it('should format kilobytes correctly', () => {
    expect(formatBytes(1024 * 100)).toBe('100 KB');
  });

  it('should format megabytes correctly', () => {
    expect(formatBytes(1024 * 1024)).toBe('1 MB');
    expect(formatBytes(1024 * 1024 * 5.5)).toBe('5.5 MB');
  });

  it('should format gigabytes correctly', () => {
    expect(formatBytes(1024 * 1024 * 1024)).toBe('1 GB');
  });
});

describe('DashboardService', () => {
  let service;
  let store;

  beforeEach(() => {
    store = {};
    service = new DashboardService(store);
  });

  describe('constructor', () => {
    it('should initialize with store reference', () => {
      expect(service.store).toBe(store);
    });
  });

  describe('ensureDashboard', () => {
    it('should create dashboard store if not exists', () => {
      expect(store.dashboard).toBeUndefined();
      service.ensureDashboard();
      expect(store.dashboard).toBeDefined();
      expect(store.dashboard.lifetimeStats).toBeDefined();
      expect(store.dashboard.sessionStats).toBeDefined();
      expect(store.dashboard.activities).toBeDefined();
    });

    it('should not overwrite existing dashboard', () => {
      store.dashboard = { custom: 'value' };
      service.ensureDashboard();
      expect(store.dashboard.custom).toBe('value');
    });
  });

  describe('getLifetimeStats', () => {
    it('should return default stats when no data exists', () => {
      const stats = service.getLifetimeStats();
      expect(stats.totalSendersUnsubscribed).toBe(0);
      expect(stats.totalEmailsDeleted).toBe(0);
      expect(stats.totalStorageReclaimed).toBe(0);
      expect(stats.estimatedMonthlyReduction).toBe(0);
    });

    it('should return stored lifetime stats', () => {
      store.dashboard = {
        lifetimeStats: {
          totalSendersUnsubscribed: 10,
          totalEmailsDeleted: 500,
          totalStorageReclaimed: 1024 * 1024 * 100,
          unsubscribeActions: []
        }
      };

      const stats = service.getLifetimeStats();
      expect(stats.totalSendersUnsubscribed).toBe(10);
      expect(stats.totalEmailsDeleted).toBe(500);
      expect(stats.totalStorageReclaimed).toBe(1024 * 1024 * 100);
    });
  });

  describe('calculateMonthlyReduction', () => {
    it('should return 0 for empty actions', () => {
      expect(service.calculateMonthlyReduction([])).toBe(0);
      expect(service.calculateMonthlyReduction(null)).toBe(0);
    });

    it('should calculate based on email count and days', () => {
      const actions = [
        { emailCount: 30, daysSinceFirst: 30 } // 1 per day = 30 per month
      ];
      expect(service.calculateMonthlyReduction(actions)).toBe(30);
    });

    it('should calculate based on frequency', () => {
      const actions = [
        { frequency: 'daily' }, // 30 per month
        { frequency: 'weekly' } // 4 per month
      ];
      expect(service.calculateMonthlyReduction(actions)).toBe(34);
    });

    it('should handle mixed actions', () => {
      const actions = [
        { emailCount: 60, daysSinceFirst: 30 }, // 2 per day = 60 per month
        { frequency: 'monthly' } // 1 per month
      ];
      expect(service.calculateMonthlyReduction(actions)).toBe(61);
    });
  });

  describe('getSessionStats', () => {
    it('should return default session stats', () => {
      const stats = service.getSessionStats();
      expect(stats.actionsCount).toBe(0);
      expect(stats.emailsCleaned).toBe(0);
      expect(stats.storageReclaimed).toBe(0);
      expect(stats.sessionDuration).toBeGreaterThanOrEqual(0);
    });

    it('should return stored session stats', () => {
      const startTime = Date.now() - 60000; // 1 minute ago
      store.dashboard = {
        sessionStats: {
          actionsCount: 5,
          emailsCleaned: 100,
          storageReclaimed: 1024 * 1024,
          startTime
        }
      };

      const stats = service.getSessionStats();
      expect(stats.actionsCount).toBe(5);
      expect(stats.emailsCleaned).toBe(100);
      expect(stats.storageReclaimed).toBe(1024 * 1024);
      expect(stats.sessionDuration).toBeGreaterThanOrEqual(60000);
    });
  });

  describe('getQuickActions', () => {
    it('should return empty array when no data', async () => {
      const actions = await service.getQuickActions();
      expect(actions).toEqual([]);
    });

    it('should include notifications action when available', async () => {
      store.categories = {
        stats: {
          notifications: { count: 50 }
        }
      };

      const actions = await service.getQuickActions();
      const notifAction = actions.find(a => a.id === 'notifications');
      expect(notifAction).toBeDefined();
      expect(notifAction.count).toBe(50);
      expect(notifAction.targetTab).toBe('categories');
    });

    it('should include senders needing attention', async () => {
      store.senders = {
        list: [
          { isLowEngagement: true },
          { isLowEngagement: true },
          { isInactive: true },
          { isLowEngagement: false, isInactive: false }
        ]
      };

      const actions = await service.getQuickActions();
      const senderAction = actions.find(a => a.id === 'senders-attention');
      expect(senderAction).toBeDefined();
      expect(senderAction.count).toBe(3);
      expect(senderAction.targetTab).toBe('senders');
    });

    it('should include old emails action', async () => {
      store.inbox = {
        stats: { olderThanYear: 1000 }
      };

      const actions = await service.getQuickActions();
      const oldAction = actions.find(a => a.id === 'old-emails');
      expect(oldAction).toBeDefined();
      expect(oldAction.count).toBe(1000);
      expect(oldAction.targetTab).toBe('inbox-zero');
    });

    it('should include large attachments action', async () => {
      store.inbox = {
        quickActionStats: {
          largeAttachments: { count: 25 }
        }
      };

      const actions = await service.getQuickActions();
      const attachAction = actions.find(a => a.id === 'attachments');
      expect(attachAction).toBeDefined();
      expect(attachAction.count).toBe(25);
      expect(attachAction.targetTab).toBe('inbox-zero');
    });
  });

  describe('getActivityFeed', () => {
    it('should return empty array when no activities', () => {
      const activities = service.getActivityFeed();
      expect(activities).toEqual([]);
    });

    it('should return activities with undo status', () => {
      const now = Date.now();
      store.dashboard = {
        activities: [
          { id: '1', undoExpiresAt: now + 10000 },
          { id: '2', undoExpiresAt: now - 10000 },
          { id: '3' }
        ]
      };

      const activities = service.getActivityFeed();
      expect(activities.length).toBe(3);
      expect(activities[0].canUndo).toBe(true);
      expect(activities[0].undoTimeRemaining).toBeGreaterThan(0);
      expect(activities[1].canUndo).toBe(false);
      expect(activities[2].canUndo).toBe(false);
    });

    it('should respect limit parameter', () => {
      store.dashboard = {
        activities: Array(50).fill(null).map((_, i) => ({ id: String(i) }))
      };

      const activities = service.getActivityFeed(10);
      expect(activities.length).toBe(10);
    });
  });

  describe('recordActivity', () => {
    it('should create activity with timestamp and id', () => {
      const activity = service.recordActivity({
        type: 'delete',
        description: 'Test activity'
      });

      expect(activity.id).toMatch(/^activity_\d+$/);
      expect(activity.timestamp).toBeDefined();
      expect(activity.type).toBe('delete');
      expect(activity.description).toBe('Test activity');
    });

    it('should add activity to beginning of list', () => {
      service.recordActivity({ type: 'first' });
      service.recordActivity({ type: 'second' });

      expect(store.dashboard.activities[0].type).toBe('second');
      expect(store.dashboard.activities[1].type).toBe('first');
    });

    it('should update session stats', () => {
      service.recordActivity({
        type: 'cleanup',
        emailsAffected: 50,
        storageReclaimed: 1024 * 1024
      });

      expect(store.dashboard.sessionStats.actionsCount).toBe(1);
      expect(store.dashboard.sessionStats.emailsCleaned).toBe(50);
      expect(store.dashboard.sessionStats.storageReclaimed).toBe(1024 * 1024);
    });

    it('should update lifetime stats for unsubscribe', () => {
      service.recordActivity({
        type: 'unsubscribe',
        count: 3
      });

      expect(store.dashboard.lifetimeStats.totalSendersUnsubscribed).toBe(3);
    });

    it('should update lifetime stats for delete', () => {
      service.recordActivity({
        type: 'delete',
        emailsAffected: 100,
        storageReclaimed: 1024 * 1024 * 5
      });

      expect(store.dashboard.lifetimeStats.totalEmailsDeleted).toBe(100);
      expect(store.dashboard.lifetimeStats.totalStorageReclaimed).toBe(1024 * 1024 * 5);
    });

    it('should limit activities to 100', () => {
      for (let i = 0; i < 110; i++) {
        service.recordActivity({ type: 'test', index: i });
      }

      expect(store.dashboard.activities.length).toBe(100);
    });
  });

  describe('resetSessionStats', () => {
    it('should reset session stats', () => {
      service.recordActivity({
        type: 'delete',
        emailsAffected: 50,
        storageReclaimed: 1024
      });

      expect(store.dashboard.sessionStats.actionsCount).toBe(1);

      service.resetSessionStats();

      expect(store.dashboard.sessionStats.actionsCount).toBe(0);
      expect(store.dashboard.sessionStats.emailsCleaned).toBe(0);
      expect(store.dashboard.sessionStats.storageReclaimed).toBe(0);
      expect(store.dashboard.sessionStats.startTime).toBeDefined();
    });
  });
});

describe('generateExportData', () => {
  it('should return empty array for empty store', () => {
    const sections = generateExportData({});
    expect(sections).toEqual([]);
  });

  it('should generate subscriptions section', () => {
    const store = {
      subscriptions: [
        {
          senderEmail: 'test@example.com',
          senderName: 'Test',
          emailCount: 10,
          firstEmailDate: '2024-01-01',
          lastEmailDate: '2024-06-01',
          frequency: 'weekly',
          storageSizeBytes: 1024,
          category: 'newsletter',
          unsubscribeMethod: 'header'
        }
      ]
    };

    const sections = generateExportData(store);
    expect(sections.length).toBe(1);
    expect(sections[0].title).toBe('Subscriptions');
    expect(sections[0].rows.length).toBe(1);
  });

  it('should generate senders section', () => {
    const store = {
      senders: {
        list: [
          {
            email: 'sender@example.com',
            name: 'Sender',
            totalEmails: 50,
            readCount: 40,
            replyCount: 5,
            replyRate: 0.1,
            readRate: 0.8,
            engagementScore: 'medium',
            totalSize: 5000,
            isSubscription: true,
            isInactive: false,
            firstEmailDate: '2024-01-01',
            lastEmailDate: '2024-06-01'
          }
        ]
      }
    };

    const sections = generateExportData(store);
    expect(sections.length).toBe(1);
    expect(sections[0].title).toBe('All Senders');
  });

  it('should generate categories section', () => {
    const store = {
      categories: {
        stats: {
          notifications: { count: 100, unread: 10, size: 5000, isProtected: false },
          receipts: { count: 50, unread: 5, size: 2500, isProtected: true }
        }
      }
    };

    const sections = generateExportData(store);
    expect(sections.length).toBe(1);
    expect(sections[0].title).toBe('Categories');
    expect(sections[0].rows.length).toBe(2);
  });

  it('should generate activities section', () => {
    const store = {
      dashboard: {
        activities: [
          {
            timestamp: Date.now(),
            type: 'cleanup',
            description: 'Cleaned up inbox',
            emailsAffected: 50,
            storageReclaimed: 1024 * 1024
          }
        ]
      }
    };

    const sections = generateExportData(store);
    expect(sections.length).toBe(1);
    expect(sections[0].title).toBe('Cleanup History');
  });

  it('should generate multiple sections', () => {
    const store = {
      subscriptions: [{ senderEmail: 'a@b.com', senderName: 'A', emailCount: 1 }],
      senders: {
        list: [{ email: 'b@c.com', name: 'B', totalEmails: 2, replyRate: 0.5, readRate: 0.8 }]
      },
      categories: { stats: { notifications: { count: 10 } } }
    };

    const sections = generateExportData(store);
    expect(sections.length).toBe(3);
  });
});

describe('exportDataToCsv', () => {
  it('should convert sections to CSV string', () => {
    const sections = [
      {
        title: 'Test Section',
        headers: ['Name', 'Value'],
        rows: [
          ['Row 1', '100'],
          ['Row 2', '200']
        ]
      }
    ];

    const csv = exportDataToCsv(sections);
    expect(csv).toContain('### Test Section ###');
    expect(csv).toContain('"Name","Value"');
    expect(csv).toContain('"Row 1","100"');
    expect(csv).toContain('"Row 2","200"');
  });

  it('should escape quotes in values', () => {
    const sections = [
      {
        title: 'Test',
        headers: ['Text'],
        rows: [['Value with "quotes"']]
      }
    ];

    const csv = exportDataToCsv(sections);
    expect(csv).toContain('""quotes""');
  });

  it('should handle multiple sections', () => {
    const sections = [
      { title: 'Section 1', headers: ['A'], rows: [['1']] },
      { title: 'Section 2', headers: ['B'], rows: [['2']] }
    ];

    const csv = exportDataToCsv(sections);
    expect(csv).toContain('### Section 1 ###');
    expect(csv).toContain('### Section 2 ###');
  });
});

describe('DashboardService edge cases', () => {
  let service;
  let store;

  beforeEach(() => {
    store = {};
    service = new DashboardService(store);
  });

  it('should handle activities without emailsAffected', () => {
    service.recordActivity({ type: 'other' });
    expect(store.dashboard.sessionStats.emailsCleaned).toBe(0);
  });

  it('should handle activities without storageReclaimed', () => {
    service.recordActivity({ type: 'other' });
    expect(store.dashboard.sessionStats.storageReclaimed).toBe(0);
  });

  it('should handle unsubscribe activity without count', () => {
    service.recordActivity({ type: 'unsubscribe' });
    expect(store.dashboard.lifetimeStats.totalSendersUnsubscribed).toBe(1);
  });

  it('should handle delete activity without values', () => {
    service.recordActivity({ type: 'delete' });
    expect(store.dashboard.lifetimeStats.totalEmailsDeleted).toBe(0);
  });

  it('should handle cleanup activity type', () => {
    service.recordActivity({
      type: 'cleanup',
      emailsAffected: 25,
      storageReclaimed: 512
    });
    expect(store.dashboard.lifetimeStats.totalEmailsDeleted).toBe(25);
    expect(store.dashboard.lifetimeStats.totalStorageReclaimed).toBe(512);
  });
});

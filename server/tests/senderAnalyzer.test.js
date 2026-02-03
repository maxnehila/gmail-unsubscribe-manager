import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  calculateEngagementScore,
  isInactiveSender,
  isLowEngagement,
  SenderAnalyzer
} from '../services/senderAnalyzer.js';

// Mock the gmail service
vi.mock('../services/gmail.js', () => ({
  getGmailClient: vi.fn(() => ({
    users: {
      messages: {
        list: vi.fn(),
        get: vi.fn()
      }
    }
  }))
}));

describe('calculateEngagementScore', () => {
  it('should return "high" for reply rate > 50%', () => {
    expect(calculateEngagementScore(0.6, 0.2)).toBe('high');
    expect(calculateEngagementScore(0.51, 0)).toBe('high');
  });

  it('should return "high" for read rate > 80%', () => {
    expect(calculateEngagementScore(0, 0.85)).toBe('high');
    expect(calculateEngagementScore(0.1, 0.81)).toBe('high');
  });

  it('should return "medium" for reply rate > 0 but <= 50%', () => {
    expect(calculateEngagementScore(0.1, 0.1)).toBe('medium');
    expect(calculateEngagementScore(0.5, 0.2)).toBe('medium');
    expect(calculateEngagementScore(0.01, 0)).toBe('medium');
  });

  it('should return "medium" for read rate > 30% but <= 80%', () => {
    expect(calculateEngagementScore(0, 0.5)).toBe('medium');
    expect(calculateEngagementScore(0, 0.31)).toBe('medium');
    expect(calculateEngagementScore(0, 0.8)).toBe('medium');
  });

  it('should return "low" for 0% reply and <= 30% read', () => {
    expect(calculateEngagementScore(0, 0)).toBe('low');
    expect(calculateEngagementScore(0, 0.1)).toBe('low');
    expect(calculateEngagementScore(0, 0.3)).toBe('low');
  });
});

describe('isInactiveSender', () => {
  it('should return true for null/undefined date', () => {
    expect(isInactiveSender(null)).toBe(true);
    expect(isInactiveSender(undefined)).toBe(true);
  });

  it('should return true for date older than 6 months', () => {
    const sevenMonthsAgo = new Date(Date.now() - 210 * 24 * 60 * 60 * 1000).toISOString();
    expect(isInactiveSender(sevenMonthsAgo)).toBe(true);
  });

  it('should return false for date within 6 months', () => {
    const fiveMonthsAgo = new Date(Date.now() - 150 * 24 * 60 * 60 * 1000).toISOString();
    expect(isInactiveSender(fiveMonthsAgo)).toBe(false);
  });

  it('should return false for recent date', () => {
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    expect(isInactiveSender(yesterday)).toBe(false);
  });
});

describe('isLowEngagement', () => {
  it('should return true for 0% reply and < 10% read', () => {
    expect(isLowEngagement(0, 0)).toBe(true);
    expect(isLowEngagement(0, 0.05)).toBe(true);
    expect(isLowEngagement(0, 0.09)).toBe(true);
  });

  it('should return false for any reply rate > 0', () => {
    expect(isLowEngagement(0.01, 0)).toBe(false);
    expect(isLowEngagement(0.5, 0.05)).toBe(false);
  });

  it('should return false for read rate >= 10%', () => {
    expect(isLowEngagement(0, 0.1)).toBe(false);
    expect(isLowEngagement(0, 0.5)).toBe(false);
  });
});

describe('SenderAnalyzer', () => {
  let analyzer;
  let mockOnProgress;

  beforeEach(() => {
    vi.clearAllMocks();
    mockOnProgress = vi.fn();
    analyzer = new SenderAnalyzer({}, mockOnProgress);
  });

  describe('constructor', () => {
    it('should initialize with empty senders map', () => {
      expect(analyzer.senders.size).toBe(0);
      expect(analyzer.cancelled).toBe(false);
    });

    it('should set onProgress callback', () => {
      expect(analyzer.onProgress).toBe(mockOnProgress);
    });
  });

  describe('cancel', () => {
    it('should set cancelled flag to true', () => {
      expect(analyzer.cancelled).toBe(false);
      analyzer.cancel();
      expect(analyzer.cancelled).toBe(true);
    });
  });

  describe('buildQuery', () => {
    it('should return empty string for "all"', () => {
      expect(analyzer.buildQuery('all')).toBe('');
    });

    it('should return date filter for "30days"', () => {
      const query = analyzer.buildQuery('30days');
      expect(query).toMatch(/^after:\d{4}-\d{2}-\d{2}$/);
    });

    it('should return date filter for "6months"', () => {
      const query = analyzer.buildQuery('6months');
      expect(query).toMatch(/^after:\d{4}-\d{2}-\d{2}$/);
    });

    it('should return date filter for "1year"', () => {
      const query = analyzer.buildQuery('1year');
      expect(query).toMatch(/^after:\d{4}-\d{2}-\d{2}$/);
    });
  });

  describe('parseFrom', () => {
    it('should parse email with name and angle brackets', () => {
      const result = analyzer.parseFrom('John Doe <john@example.com>');
      expect(result.email).toBe('john@example.com');
      expect(result.name).toBe('John Doe');
    });

    it('should parse email with quoted name', () => {
      const result = analyzer.parseFrom('"Jane Doe" <jane@example.com>');
      expect(result.email).toBe('jane@example.com');
      expect(result.name).toBe('Jane Doe');
    });

    it('should handle email in angle brackets without name', () => {
      const result = analyzer.parseFrom('<user@example.com>');
      expect(result.email).toBe('user@example.com');
    });

    it('should return null for invalid input', () => {
      const result = analyzer.parseFrom('invalid');
      expect(result.email).toBeNull();
    });

    it('should lowercase email addresses', () => {
      const result = analyzer.parseFrom('Test <USER@EXAMPLE.COM>');
      expect(result.email).toBe('user@example.com');
    });
  });

  describe('buildSenderList', () => {
    it('should build empty list from empty map', () => {
      const list = analyzer.buildSenderList();
      expect(list).toEqual([]);
    });

    it('should calculate rates correctly', () => {
      analyzer.senders.set('test@example.com', {
        email: 'test@example.com',
        name: 'Test User',
        totalEmails: 10,
        readCount: 9, // 90% read rate (> 80% = high)
        replyCount: 2,
        firstEmailDate: '2024-01-01',
        lastEmailDate: '2024-06-01',
        totalSize: 10000,
        isSubscription: false,
        messageIds: ['1', '2', '3'],
        recentEmails: []
      });

      const list = analyzer.buildSenderList();

      expect(list.length).toBe(1);
      expect(list[0].replyRate).toBe(0.2);
      expect(list[0].readRate).toBe(0.9);
      expect(list[0].engagementScore).toBe('high');
    });

    it('should sort by totalEmails descending', () => {
      analyzer.senders.set('low@example.com', {
        email: 'low@example.com',
        name: 'Low',
        totalEmails: 5,
        readCount: 0,
        replyCount: 0,
        totalSize: 0,
        messageIds: [],
        recentEmails: []
      });
      analyzer.senders.set('high@example.com', {
        email: 'high@example.com',
        name: 'High',
        totalEmails: 100,
        readCount: 0,
        replyCount: 0,
        totalSize: 0,
        messageIds: [],
        recentEmails: []
      });

      const list = analyzer.buildSenderList();

      expect(list[0].email).toBe('high@example.com');
      expect(list[1].email).toBe('low@example.com');
    });
  });

  describe('generateInsights', () => {
    it('should generate insights from sender list', () => {
      const senders = [
        {
          email: 'never@example.com',
          replyCount: 0,
          replyRate: 0,
          readRate: 0,
          totalEmails: 50,
          totalSize: 50000,
          isInactive: false,
          isLowEngagement: true
        },
        {
          email: 'active@example.com',
          replyCount: 10,
          replyRate: 0.5,
          readRate: 0.8,
          totalEmails: 20,
          totalSize: 20000,
          isInactive: false,
          isLowEngagement: false
        },
        {
          email: 'inactive@example.com',
          replyCount: 0,
          replyRate: 0,
          readRate: 0.5,
          totalEmails: 30,
          totalSize: 30000,
          isInactive: true,
          isLowEngagement: false
        },
        {
          email: 'highvol@example.com',
          replyCount: 5,
          replyRate: 0.1,
          readRate: 0.9,
          totalEmails: 100,
          totalSize: 100000,
          isInactive: false,
          isLowEngagement: false
        }
      ];

      const insights = SenderAnalyzer.generateInsights(senders);

      expect(insights.neverReplied.count).toBe(2);
      expect(insights.neverReplied.emailCount).toBe(80);

      expect(insights.inactive.count).toBe(1);
      expect(insights.inactive.emailCount).toBe(30);

      expect(insights.lowEngagement.count).toBe(1);
      expect(insights.lowEngagement.emailCount).toBe(50);

      expect(insights.highVolume.count).toBe(1); // only highvol@example.com has > 50
      expect(insights.highVolume.emailCount).toBe(100);

      expect(insights.total.senderCount).toBe(4);
      expect(insights.total.emailCount).toBe(200);
      expect(insights.total.sizeBytes).toBe(200000);
    });

    it('should handle empty sender list', () => {
      const insights = SenderAnalyzer.generateInsights([]);

      expect(insights.neverReplied.count).toBe(0);
      expect(insights.total.senderCount).toBe(0);
    });
  });
});

describe('SenderAnalyzer integration', () => {
  it('should correctly identify low engagement sender', () => {
    const replyRate = 0;
    const readRate = 0.05;

    expect(isLowEngagement(replyRate, readRate)).toBe(true);
    expect(calculateEngagementScore(replyRate, readRate)).toBe('low');
  });

  it('should correctly identify high engagement sender', () => {
    const replyRate = 0.6;
    const readRate = 0.9;

    expect(isLowEngagement(replyRate, readRate)).toBe(false);
    expect(calculateEngagementScore(replyRate, readRate)).toBe('high');
  });
});

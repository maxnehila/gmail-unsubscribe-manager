import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { UnifiedScanner } from '../services/unifiedScanner.js';

// Mock the gmail module
vi.mock('../services/gmail.js', () => ({
  getGmailClient: vi.fn(() => ({
    users: {
      messages: {
        list: vi.fn(),
        get: vi.fn()
      },
      getProfile: vi.fn()
    }
  }))
}));

// Mock the categorizer module
vi.mock('../services/categorizer.js', () => ({
  categorize: vi.fn(() => ({ category: 'promotional', isProtected: false })),
  calculateFrequency: vi.fn(() => 'weekly')
}));

// Mock the smart categorizer module
vi.mock('../services/smartCategorizer.js', () => ({
  detectSmartCategory: vi.fn(() => 'promotional'),
  isProtectedEmail: vi.fn(() => false),
  CATEGORIES: ['promotional', 'notifications', 'social', 'receipts', 'shipping', 'calendar', 'cold_outreach', 'reports', 'other']
}));

// Mock the sender analyzer module
vi.mock('../services/senderAnalyzer.js', () => ({
  calculateEngagementScore: vi.fn(() => 'medium'),
  isInactiveSender: vi.fn(() => false),
  isLowEngagement: vi.fn(() => false)
}));

import { getGmailClient } from '../services/gmail.js';

describe('UnifiedScanner', () => {
  let scanner;
  let mockGmail;
  let progressCallback;

  beforeEach(() => {
    vi.clearAllMocks();
    progressCallback = vi.fn();
    mockGmail = getGmailClient();
    scanner = new UnifiedScanner({ access_token: 'test-token' }, progressCallback);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('constructor', () => {
    it('should initialize with correct properties', () => {
      expect(scanner.cancelled).toBe(false);
      expect(scanner.senderMap).toBeInstanceOf(Map);
      expect(scanner.emailsByCategory).toBeInstanceOf(Map);
      expect(scanner.senderAnalysis).toBeInstanceOf(Map);
    });

    it('should initialize all categories', () => {
      const categories = ['promotional', 'notifications', 'social', 'receipts', 'shipping', 'calendar', 'cold_outreach', 'reports', 'other'];
      categories.forEach(cat => {
        expect(scanner.emailsByCategory.has(cat)).toBe(true);
        expect(scanner.emailsByCategory.get(cat)).toEqual([]);
      });
    });
  });

  describe('cancel', () => {
    it('should set cancelled to true', () => {
      expect(scanner.cancelled).toBe(false);
      scanner.cancel();
      expect(scanner.cancelled).toBe(true);
    });
  });

  describe('buildQuery', () => {
    it('should return empty string for "all" time range', () => {
      expect(scanner.buildQuery('all')).toBe('');
    });

    it('should build query for 30 days', () => {
      const query = scanner.buildQuery('30days');
      expect(query).toMatch(/^after:\d{4}-\d{2}-\d{2}$/);
    });

    it('should build query for 6 months', () => {
      const query = scanner.buildQuery('6months');
      expect(query).toMatch(/^after:\d{4}-\d{2}-\d{2}$/);
    });

    it('should build query for 1 year', () => {
      const query = scanner.buildQuery('1year');
      expect(query).toMatch(/^after:\d{4}-\d{2}-\d{2}$/);
    });
  });

  describe('parseFrom', () => {
    it('should parse email with name', () => {
      const result = scanner.parseFrom('John Doe <john@example.com>');
      expect(result.email).toBe('john@example.com');
      expect(result.name).toBe('John Doe');
    });

    it('should parse email without name', () => {
      const result = scanner.parseFrom('jane@example.com');
      expect(result.email).toBe('jane@example.com');
      expect(result.name).toBe('jane'); // Falls back to email prefix when no name
    });

    it('should handle quoted name', () => {
      const result = scanner.parseFrom('"John Doe" <john@example.com>');
      expect(result.email).toBe('john@example.com');
      expect(result.name).toBe('John Doe');
    });

    it('should return null for invalid format', () => {
      const result = scanner.parseFrom('invalid');
      expect(result.email).toBe(null);
      expect(result.name).toBe(null);
    });
  });

  describe('getTotalCategorizedCount', () => {
    it('should return 0 initially', () => {
      expect(scanner.getTotalCategorizedCount()).toBe(0);
    });

    it('should count emails across all categories', () => {
      scanner.emailsByCategory.get('promotional').push({ id: '1' });
      scanner.emailsByCategory.get('notifications').push({ id: '2' }, { id: '3' });
      expect(scanner.getTotalCategorizedCount()).toBe(3);
    });
  });

  describe('updateSenderMap', () => {
    it('should add new sender to map', () => {
      scanner.updateSenderMap(
        'test@example.com',
        'Test Sender',
        '2024-01-01',
        1024,
        'Test Subject',
        'msg1',
        '<http://unsubscribe.example.com>',
        null
      );

      expect(scanner.senderMap.has('test@example.com')).toBe(true);
      const sender = scanner.senderMap.get('test@example.com');
      expect(sender.senderEmail).toBe('test@example.com');
      expect(sender.senderName).toBe('Test Sender');
      expect(sender.emailCount).toBe(1);
      expect(sender.storageSizeBytes).toBe(1024);
      expect(sender.messageIds).toContain('msg1');
    });

    it('should update existing sender', () => {
      scanner.updateSenderMap('test@example.com', 'Test', '2024-01-01', 1024, 'Subject 1', 'msg1', null, null);
      scanner.updateSenderMap('test@example.com', 'Test', '2024-01-02', 2048, 'Subject 2', 'msg2', null, null);

      const sender = scanner.senderMap.get('test@example.com');
      expect(sender.emailCount).toBe(2);
      expect(sender.storageSizeBytes).toBe(3072);
      expect(sender.messageIds).toEqual(['msg1', 'msg2']);
    });
  });

  describe('updateSenderAnalysis', () => {
    it('should add new sender for analysis', () => {
      scanner.updateSenderAnalysis(
        'test@example.com',
        'Test Sender',
        '2024-01-01',
        1024,
        'msg1',
        'Test Subject',
        false,
        null
      );

      expect(scanner.senderAnalysis.has('test@example.com')).toBe(true);
      const sender = scanner.senderAnalysis.get('test@example.com');
      expect(sender.email).toBe('test@example.com');
      expect(sender.totalEmails).toBe(1);
      expect(sender.readCount).toBe(1); // Not unread means read
    });

    it('should track unread status', () => {
      scanner.updateSenderAnalysis('test@example.com', 'Test', '2024-01-01', 1024, 'msg1', 'Subject', true, null);

      const sender = scanner.senderAnalysis.get('test@example.com');
      expect(sender.readCount).toBe(0);
    });
  });

  describe('buildSubscriptionList', () => {
    it('should return empty array when no senders', () => {
      expect(scanner.buildSubscriptionList()).toEqual([]);
    });

    it('should filter out senders with less than 3 emails and no unsubscribe', () => {
      scanner.updateSenderMap('test@example.com', 'Test', '2024-01-01', 1024, 'Subject', 'msg1', null, null);
      scanner.updateSenderMap('test@example.com', 'Test', '2024-01-02', 1024, 'Subject', 'msg2', null, null);

      expect(scanner.buildSubscriptionList()).toEqual([]);
    });

    it('should include senders with 3+ emails', () => {
      scanner.updateSenderMap('test@example.com', 'Test', '2024-01-01', 1024, 'Subject', 'msg1', null, null);
      scanner.updateSenderMap('test@example.com', 'Test', '2024-01-02', 1024, 'Subject', 'msg2', null, null);
      scanner.updateSenderMap('test@example.com', 'Test', '2024-01-03', 1024, 'Subject', 'msg3', null, null);

      const result = scanner.buildSubscriptionList();
      expect(result.length).toBe(1);
      expect(result[0].senderEmail).toBe('test@example.com');
      expect(result[0].emailCount).toBe(3);
    });

    it('should include senders with unsubscribe header', () => {
      scanner.updateSenderMap('test@example.com', 'Test', '2024-01-01', 1024, 'Subject', 'msg1', '<http://unsub.example.com>', null);

      const result = scanner.buildSubscriptionList();
      expect(result.length).toBe(1);
      expect(result[0].unsubscribeMethod).toBe('header');
    });
  });

  describe('buildCategoryResults', () => {
    it('should return stats for all categories', () => {
      scanner.emailsByCategory.get('promotional').push({
        id: 'msg1',
        sizeEstimate: 1024,
        isUnread: true
      });

      const result = scanner.buildCategoryResults();

      expect(result.stats.promotional).toEqual({
        count: 1,
        sizeBytes: 1024,
        unreadCount: 1
      });
      expect(result.stats.total).toEqual({
        count: 1,
        sizeBytes: 1024,
        unreadCount: 1
      });
    });
  });

  describe('buildSenderList', () => {
    it('should return empty array when no senders analyzed', () => {
      expect(scanner.buildSenderList()).toEqual([]);
    });

    it('should build sender list with engagement metrics', () => {
      scanner.updateSenderAnalysis('test@example.com', 'Test', '2024-01-01', 1024, 'msg1', 'Subject', false, null);

      const result = scanner.buildSenderList();
      expect(result.length).toBe(1);
      expect(result[0].email).toBe('test@example.com');
      expect(result[0].totalEmails).toBe(1);
      expect(result[0].readCount).toBe(1);
      expect(result[0].readRate).toBe(1);
    });
  });

  describe('withRetry', () => {
    it('should return result on first success', async () => {
      const fn = vi.fn().mockResolvedValue('success');
      const result = await scanner.withRetry(fn);
      expect(result).toBe('success');
      expect(fn).toHaveBeenCalledTimes(1);
    });

    it('should retry on rate limit error', async () => {
      const fn = vi.fn()
        .mockRejectedValueOnce({ code: 429, message: 'Rate Limit' })
        .mockResolvedValueOnce('success');

      const result = await scanner.withRetry(fn, 2);
      expect(result).toBe('success');
      expect(fn).toHaveBeenCalledTimes(2);
    });

    it('should throw after max retries', async () => {
      const error = new Error('Rate Limit');
      error.code = 429;
      const fn = vi.fn().mockRejectedValue(error);

      await expect(scanner.withRetry(fn, 2)).rejects.toThrow('Rate Limit');
      expect(fn).toHaveBeenCalledTimes(2);
    });
  });
});

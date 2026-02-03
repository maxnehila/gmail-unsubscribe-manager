import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CategoryScanner } from '../services/categoryScanner.js';
import { CATEGORIES } from '../services/smartCategorizer.js';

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

describe('CategoryScanner', () => {
  let scanner;
  let mockOnProgress;

  beforeEach(() => {
    vi.clearAllMocks();
    mockOnProgress = vi.fn();
    scanner = new CategoryScanner({}, mockOnProgress);
  });

  describe('constructor', () => {
    it('should initialize with all category maps', () => {
      expect(scanner.cancelled).toBe(false);
      expect(scanner.emailsByCategory.size).toBe(CATEGORIES.length);

      // Each category should have an empty array
      for (const cat of CATEGORIES) {
        expect(scanner.emailsByCategory.get(cat)).toEqual([]);
      }
    });

    it('should set onProgress callback', () => {
      expect(scanner.onProgress).toBe(mockOnProgress);
    });
  });

  describe('cancel', () => {
    it('should set cancelled flag to true', () => {
      expect(scanner.cancelled).toBe(false);
      scanner.cancel();
      expect(scanner.cancelled).toBe(true);
    });
  });

  describe('buildQuery', () => {
    it('should return empty string for "all" time range', () => {
      const query = scanner.buildQuery('all');
      expect(query).toBe('');
    });

    it('should return empty string for undefined time range', () => {
      const query = scanner.buildQuery(undefined);
      expect(query).toBe('');
    });

    it('should return date filter for "30days"', () => {
      const query = scanner.buildQuery('30days');
      expect(query).toMatch(/^after:\d{4}-\d{2}-\d{2}$/);

      // Verify it's approximately 30 days ago
      const dateStr = query.replace('after:', '');
      const filterDate = new Date(dateStr);
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      expect(Math.abs(filterDate - thirtyDaysAgo)).toBeLessThan(24 * 60 * 60 * 1000);
    });

    it('should return date filter for "6months"', () => {
      const query = scanner.buildQuery('6months');
      expect(query).toMatch(/^after:\d{4}-\d{2}-\d{2}$/);
    });

    it('should return date filter for "1year"', () => {
      const query = scanner.buildQuery('1year');
      expect(query).toMatch(/^after:\d{4}-\d{2}-\d{2}$/);
    });
  });

  describe('parseFrom', () => {
    it('should parse email with name and angle brackets', () => {
      const result = scanner.parseFrom('John Doe <john@example.com>');
      expect(result.email).toBe('john@example.com');
      expect(result.name).toBe('John Doe');
    });

    it('should parse email with quoted name', () => {
      const result = scanner.parseFrom('"Jane Doe" <jane@example.com>');
      expect(result.email).toBe('jane@example.com');
      expect(result.name).toBe('Jane Doe');
    });

    it('should handle email in angle brackets without name', () => {
      const result = scanner.parseFrom('<user@example.com>');
      expect(result.email).toBe('user@example.com');
    });

    it('should return null email for invalid input', () => {
      const result = scanner.parseFrom('invalid');
      expect(result.email).toBeNull();
    });

    it('should lowercase email addresses', () => {
      const result = scanner.parseFrom('Test <USER@EXAMPLE.COM>');
      expect(result.email).toBe('user@example.com');
    });

    it('should trim whitespace from name', () => {
      const result = scanner.parseFrom('  John Doe  <john@example.com>');
      expect(result.email).toBe('john@example.com');
      expect(result.name).toBe('John Doe');
    });
  });

  describe('buildStats', () => {
    it('should build stats from empty categories', () => {
      const stats = scanner.buildStats();

      expect(stats.total.count).toBe(0);
      expect(stats.total.sizeBytes).toBe(0);
      expect(stats.total.unreadCount).toBe(0);

      // Each category should have zero counts
      for (const cat of CATEGORIES) {
        expect(stats[cat].count).toBe(0);
        expect(stats[cat].sizeBytes).toBe(0);
        expect(stats[cat].unreadCount).toBe(0);
      }
    });

    it('should calculate stats correctly for populated categories', () => {
      // Add some test emails to promotional
      scanner.emailsByCategory.get('promotional').push(
        { sizeEstimate: 1000, isUnread: true },
        { sizeEstimate: 2000, isUnread: false }
      );

      // Add some to notifications
      scanner.emailsByCategory.get('notifications').push(
        { sizeEstimate: 500, isUnread: true }
      );

      const stats = scanner.buildStats();

      // Check promotional stats
      expect(stats.promotional.count).toBe(2);
      expect(stats.promotional.sizeBytes).toBe(3000);
      expect(stats.promotional.unreadCount).toBe(1);

      // Check notifications stats
      expect(stats.notifications.count).toBe(1);
      expect(stats.notifications.sizeBytes).toBe(500);
      expect(stats.notifications.unreadCount).toBe(1);

      // Check totals
      expect(stats.total.count).toBe(3);
      expect(stats.total.sizeBytes).toBe(3500);
      expect(stats.total.unreadCount).toBe(2);
    });

    it('should handle emails with zero size', () => {
      scanner.emailsByCategory.get('other').push(
        { sizeEstimate: 0, isUnread: false }
      );

      const stats = scanner.buildStats();
      expect(stats.other.count).toBe(1);
      expect(stats.other.sizeBytes).toBe(0);
    });
  });

  describe('withRetry', () => {
    it('should return result on success', async () => {
      const fn = vi.fn().mockResolvedValue('success');
      const result = await scanner.withRetry(fn);
      expect(result).toBe('success');
      expect(fn).toHaveBeenCalledTimes(1);
    });

    it('should retry on rate limit error code 429', async () => {
      const fn = vi.fn()
        .mockRejectedValueOnce({ code: 429 })
        .mockResolvedValue('success');

      const result = await scanner.withRetry(fn, 3);

      expect(result).toBe('success');
      expect(fn).toHaveBeenCalledTimes(2);
    });

    it('should retry on rate limit error code 403', async () => {
      const fn = vi.fn()
        .mockRejectedValueOnce({ code: 403 })
        .mockResolvedValue('success');

      const result = await scanner.withRetry(fn, 3);

      expect(result).toBe('success');
      expect(fn).toHaveBeenCalledTimes(2);
    });

    it('should retry on quota error message', async () => {
      const fn = vi.fn()
        .mockRejectedValueOnce(new Error('quota exceeded'))
        .mockResolvedValue('success');

      const result = await scanner.withRetry(fn, 3);

      expect(result).toBe('success');
      expect(fn).toHaveBeenCalledTimes(2);
    });

    it('should throw immediately for non-rate-limit errors', async () => {
      const error = new Error('Something else');
      const fn = vi.fn().mockRejectedValue(error);

      await expect(scanner.withRetry(fn)).rejects.toThrow('Something else');
      expect(fn).toHaveBeenCalledTimes(1);
    });
  });
});

describe('CategoryScanner category assignment', () => {
  it('should correctly identify promotional emails', () => {
    const { detectSmartCategory } = require('../services/smartCategorizer.js');

    const email = {
      senderEmail: 'deals@store.com',
      subject: '50% OFF Sale Today!'
    };

    expect(detectSmartCategory(email)).toBe('promotional');
  });

  it('should correctly identify notification emails', () => {
    const { detectSmartCategory } = require('../services/smartCategorizer.js');

    const email = {
      senderEmail: 'noreply@service.com',
      subject: 'Your password was changed'
    };

    expect(detectSmartCategory(email)).toBe('notifications');
  });

  it('should correctly identify social emails', () => {
    const { detectSmartCategory } = require('../services/smartCategorizer.js');

    // Use sender pattern that triggers social, not notifications
    const email = {
      senderEmail: 'messages@linkedin.com',
      subject: 'John viewed your profile'
    };

    expect(detectSmartCategory(email)).toBe('social');
  });
});

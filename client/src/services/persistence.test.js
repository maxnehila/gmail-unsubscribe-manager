import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  scanResultsStorage,
  lifetimeStatsStorage,
  cleanupHistoryStorage,
  previousSessionsStorage,
  currentSessionStorage,
  persistence
} from './persistence';

describe('Persistence Service', () => {
  let localStorageMock;

  beforeEach(() => {
    localStorageMock = {};
    vi.stubGlobal('localStorage', {
      getItem: vi.fn((key) => localStorageMock[key] || null),
      setItem: vi.fn((key, value) => { localStorageMock[key] = value; }),
      removeItem: vi.fn((key) => { delete localStorageMock[key]; })
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('scanResultsStorage', () => {
    it('should save scan results', () => {
      const results = { subscriptions: [], categories: {}, senders: [] };
      const success = scanResultsStorage.save(results);

      expect(success).toBe(true);
      expect(localStorage.setItem).toHaveBeenCalled();

      const saved = JSON.parse(localStorageMock['gmail_manager_scan_results']);
      expect(saved.results).toEqual(results);
      expect(saved.savedAt).toBeDefined();
    });

    it('should load scan results', () => {
      const data = {
        results: { subscriptions: [{ id: '1' }] },
        savedAt: '2024-01-01T00:00:00.000Z'
      };
      localStorageMock['gmail_manager_scan_results'] = JSON.stringify(data);

      const loaded = scanResultsStorage.load();
      expect(loaded).toEqual(data);
    });

    it('should return null when no data exists', () => {
      const loaded = scanResultsStorage.load();
      expect(loaded).toBeNull();
    });

    it('should clear scan results', () => {
      localStorageMock['gmail_manager_scan_results'] = '{}';
      scanResultsStorage.clear();
      expect(localStorage.removeItem).toHaveBeenCalledWith('gmail_manager_scan_results');
    });

    it('should check if results exist', () => {
      expect(scanResultsStorage.hasResults()).toBe(false);

      localStorageMock['gmail_manager_scan_results'] = JSON.stringify({
        results: { subscriptions: [] },
        savedAt: '2024-01-01'
      });
      expect(scanResultsStorage.hasResults()).toBe(true);
    });
  });

  describe('lifetimeStatsStorage', () => {
    it('should return initial stats when empty', () => {
      const stats = lifetimeStatsStorage.load();
      expect(stats).toEqual({
        totalUnsubscribed: 0,
        totalDeleted: 0,
        totalReclaimed: 0,
        totalScans: 0,
        firstScanDate: null,
        lastScanDate: null
      });
    });

    it('should save and load stats', () => {
      const stats = {
        totalUnsubscribed: 10,
        totalDeleted: 100,
        totalReclaimed: 50000,
        totalScans: 5,
        firstScanDate: '2024-01-01',
        lastScanDate: '2024-02-01'
      };
      lifetimeStatsStorage.save(stats);

      const loaded = lifetimeStatsStorage.load();
      expect(loaded).toEqual(stats);
    });

    it('should update stats correctly', () => {
      // Start with some initial stats
      lifetimeStatsStorage.save({
        totalUnsubscribed: 5,
        totalDeleted: 50,
        totalReclaimed: 10000,
        totalScans: 2,
        firstScanDate: '2024-01-01',
        lastScanDate: '2024-01-15'
      });

      const updated = lifetimeStatsStorage.update({
        unsubscribed: 3,
        deleted: 20,
        reclaimed: 5000,
        scanDate: '2024-02-01',
        incrementScans: true
      });

      expect(updated.totalUnsubscribed).toBe(8);
      expect(updated.totalDeleted).toBe(70);
      expect(updated.totalReclaimed).toBe(15000);
      expect(updated.totalScans).toBe(3);
      expect(updated.firstScanDate).toBe('2024-01-01');
      expect(updated.lastScanDate).toBe('2024-02-01');
    });

    it('should set firstScanDate on first scan', () => {
      const updated = lifetimeStatsStorage.update({
        scanDate: '2024-03-01'
      });

      expect(updated.firstScanDate).toBe('2024-03-01');
    });
  });

  describe('cleanupHistoryStorage', () => {
    it('should return empty array when no history', () => {
      expect(cleanupHistoryStorage.load()).toEqual([]);
    });

    it('should add cleanup entry', () => {
      const entry = cleanupHistoryStorage.add({
        type: 'delete',
        description: 'Deleted 10 emails',
        emailsDeleted: 10,
        storageReclaimed: 5000
      });

      expect(entry.id).toBeDefined();
      expect(entry.timestamp).toBeDefined();
      expect(entry.type).toBe('delete');

      const history = cleanupHistoryStorage.load();
      expect(history.length).toBe(1);
    });

    it('should prepend new entries', () => {
      cleanupHistoryStorage.add({ type: 'delete', description: 'First' });
      cleanupHistoryStorage.add({ type: 'unsubscribe', description: 'Second' });

      const history = cleanupHistoryStorage.load();
      expect(history[0].description).toBe('Second');
      expect(history[1].description).toBe('First');
    });

    it('should limit history to max entries', () => {
      // Add more than MAX_CLEANUP_HISTORY entries
      for (let i = 0; i < 60; i++) {
        cleanupHistoryStorage.add({ type: 'delete', description: `Entry ${i}` });
      }

      const history = cleanupHistoryStorage.load();
      expect(history.length).toBe(50); // MAX_CLEANUP_HISTORY
    });
  });

  describe('previousSessionsStorage', () => {
    it('should return empty array when no sessions', () => {
      expect(previousSessionsStorage.load()).toEqual([]);
    });

    it('should add session', () => {
      const session = previousSessionsStorage.add({
        startTime: '2024-01-01T10:00:00Z',
        actionsCount: 5,
        emailsDeleted: 50,
        storageReclaimed: 25000
      });

      expect(session.id).toBeDefined();
      expect(session.endTime).toBeDefined();

      const sessions = previousSessionsStorage.load();
      expect(sessions.length).toBe(1);
    });

    it('should limit sessions to max entries', () => {
      for (let i = 0; i < 15; i++) {
        previousSessionsStorage.add({ startTime: `2024-01-${i}`, actionsCount: i });
      }

      const sessions = previousSessionsStorage.load();
      expect(sessions.length).toBe(10); // MAX_SESSIONS
    });
  });

  describe('currentSessionStorage', () => {
    it('should start a new session', () => {
      const session = currentSessionStorage.start();

      expect(session.startTime).toBeDefined();
      expect(session.actionsCount).toBe(0);
      expect(session.emailsDeleted).toBe(0);
      expect(session.storageReclaimed).toBe(0);
      expect(session.unsubscribed).toBe(0);
      expect(session.activities).toEqual([]);
    });

    it('should update session stats', () => {
      currentSessionStorage.start();

      const updated = currentSessionStorage.update({
        actions: 1,
        deleted: 10,
        reclaimed: 5000
      });

      expect(updated.actionsCount).toBe(1);
      expect(updated.emailsDeleted).toBe(10);
      expect(updated.storageReclaimed).toBe(5000);
    });

    it('should add activity to session', () => {
      currentSessionStorage.start();

      const updated = currentSessionStorage.update({
        activity: {
          type: 'delete',
          description: 'Deleted some emails'
        }
      });

      expect(updated.activities.length).toBe(1);
      expect(updated.activities[0].type).toBe('delete');
      expect(updated.activities[0].id).toBeDefined();
      expect(updated.activities[0].timestamp).toBeDefined();
    });

    it('should end session and save to previous sessions', () => {
      currentSessionStorage.start();
      currentSessionStorage.update({ actions: 5 });

      const endedSession = currentSessionStorage.end();
      expect(endedSession.actionsCount).toBe(5);

      const previousSessions = previousSessionsStorage.load();
      expect(previousSessions.length).toBe(1);

      // Current session should be cleared
      expect(currentSessionStorage.load()).toBeNull();
    });

    it('should not save empty session to previous sessions', () => {
      currentSessionStorage.start();
      currentSessionStorage.end();

      const previousSessions = previousSessionsStorage.load();
      expect(previousSessions.length).toBe(0);
    });
  });

  describe('persistence (combined API)', () => {
    it('should clear all data', () => {
      // Add some data
      scanResultsStorage.save({ subscriptions: [] });
      lifetimeStatsStorage.save({ totalUnsubscribed: 5 });
      cleanupHistoryStorage.add({ type: 'delete' });
      previousSessionsStorage.add({ actionsCount: 1 });
      currentSessionStorage.start();

      persistence.clearAll();

      expect(scanResultsStorage.load()).toBeNull();
      expect(cleanupHistoryStorage.load()).toEqual([]);
      expect(previousSessionsStorage.load()).toEqual([]);
      expect(currentSessionStorage.load()).toBeNull();
    });

    it('should handle JSON parse errors gracefully', () => {
      localStorageMock['gmail_manager_scan_results'] = 'invalid json';
      expect(scanResultsStorage.load()).toBeNull();
    });
  });
});

/**
 * Persistence Service
 * Handles localStorage persistence for:
 * - Cleanup history (actions taken, emails deleted, storage reclaimed with timestamps)
 * - Lifetime stats (total unsubscribed, total deleted, total reclaimed)
 * - Last scan results (subscriptions, categories, senders data)
 */

const STORAGE_KEYS = {
  SCAN_RESULTS: 'gmail_manager_scan_results',
  LIFETIME_STATS: 'gmail_manager_lifetime_stats',
  CLEANUP_HISTORY: 'gmail_manager_cleanup_history',
  PREVIOUS_SESSIONS: 'gmail_manager_previous_sessions',
  CURRENT_SESSION: 'gmail_manager_current_session'
};

// Maximum number of previous sessions to store
const MAX_SESSIONS = 10;
const MAX_CLEANUP_HISTORY = 50;

/**
 * Safe JSON parse with fallback
 */
function safeJsonParse(json, fallback) {
  try {
    return json ? JSON.parse(json) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Scan Results Persistence
 */
export const scanResultsStorage = {
  save(results) {
    try {
      const data = {
        results,
        savedAt: new Date().toISOString()
      };
      localStorage.setItem(STORAGE_KEYS.SCAN_RESULTS, JSON.stringify(data));
      return true;
    } catch (error) {
      console.error('Failed to save scan results:', error);
      return false;
    }
  },

  load() {
    const data = safeJsonParse(localStorage.getItem(STORAGE_KEYS.SCAN_RESULTS), null);
    return data;
  },

  clear() {
    localStorage.removeItem(STORAGE_KEYS.SCAN_RESULTS);
  },

  getLastScanTime() {
    const data = this.load();
    return data?.savedAt || null;
  },

  hasResults() {
    return !!this.load()?.results;
  }
};

/**
 * Lifetime Stats Persistence
 */
export const lifetimeStatsStorage = {
  getInitialStats() {
    return {
      totalUnsubscribed: 0,
      totalDeleted: 0,
      totalReclaimed: 0,
      totalScans: 0,
      firstScanDate: null,
      lastScanDate: null
    };
  },

  load() {
    return safeJsonParse(
      localStorage.getItem(STORAGE_KEYS.LIFETIME_STATS),
      this.getInitialStats()
    );
  },

  save(stats) {
    try {
      localStorage.setItem(STORAGE_KEYS.LIFETIME_STATS, JSON.stringify(stats));
      return true;
    } catch (error) {
      console.error('Failed to save lifetime stats:', error);
      return false;
    }
  },

  update(updates) {
    const current = this.load();
    const updated = {
      ...current,
      totalUnsubscribed: (current.totalUnsubscribed || 0) + (updates.unsubscribed || 0),
      totalDeleted: (current.totalDeleted || 0) + (updates.deleted || 0),
      totalReclaimed: (current.totalReclaimed || 0) + (updates.reclaimed || 0),
      lastScanDate: updates.scanDate || current.lastScanDate
    };

    if (!current.firstScanDate && updates.scanDate) {
      updated.firstScanDate = updates.scanDate;
    }

    if (updates.incrementScans) {
      updated.totalScans = (current.totalScans || 0) + 1;
    }

    this.save(updated);
    return updated;
  },

  clear() {
    localStorage.removeItem(STORAGE_KEYS.LIFETIME_STATS);
  }
};

/**
 * Cleanup History Persistence
 */
export const cleanupHistoryStorage = {
  load() {
    return safeJsonParse(
      localStorage.getItem(STORAGE_KEYS.CLEANUP_HISTORY),
      []
    );
  },

  save(history) {
    try {
      // Keep only the most recent entries
      const trimmed = history.slice(0, MAX_CLEANUP_HISTORY);
      localStorage.setItem(STORAGE_KEYS.CLEANUP_HISTORY, JSON.stringify(trimmed));
      return true;
    } catch (error) {
      console.error('Failed to save cleanup history:', error);
      return false;
    }
  },

  add(entry) {
    const history = this.load();
    const newEntry = {
      id: `cleanup_${Date.now()}`,
      timestamp: new Date().toISOString(),
      ...entry
    };
    history.unshift(newEntry);
    this.save(history);
    return newEntry;
  },

  clear() {
    localStorage.removeItem(STORAGE_KEYS.CLEANUP_HISTORY);
  }
};

/**
 * Previous Sessions Persistence
 */
export const previousSessionsStorage = {
  load() {
    return safeJsonParse(
      localStorage.getItem(STORAGE_KEYS.PREVIOUS_SESSIONS),
      []
    );
  },

  save(sessions) {
    try {
      const trimmed = sessions.slice(0, MAX_SESSIONS);
      localStorage.setItem(STORAGE_KEYS.PREVIOUS_SESSIONS, JSON.stringify(trimmed));
      return true;
    } catch (error) {
      console.error('Failed to save previous sessions:', error);
      return false;
    }
  },

  add(session) {
    const sessions = this.load();
    const newSession = {
      id: `session_${Date.now()}`,
      startTime: session.startTime || new Date().toISOString(),
      endTime: new Date().toISOString(),
      ...session
    };
    sessions.unshift(newSession);
    this.save(sessions);
    return newSession;
  },

  clear() {
    localStorage.removeItem(STORAGE_KEYS.PREVIOUS_SESSIONS);
  }
};

/**
 * Current Session Tracking
 */
export const currentSessionStorage = {
  getInitialSession() {
    return {
      startTime: new Date().toISOString(),
      actionsCount: 0,
      emailsDeleted: 0,
      storageReclaimed: 0,
      unsubscribed: 0,
      activities: []
    };
  },

  load() {
    return safeJsonParse(
      localStorage.getItem(STORAGE_KEYS.CURRENT_SESSION),
      null
    );
  },

  save(session) {
    try {
      localStorage.setItem(STORAGE_KEYS.CURRENT_SESSION, JSON.stringify(session));
      return true;
    } catch (error) {
      console.error('Failed to save current session:', error);
      return false;
    }
  },

  start() {
    const session = this.getInitialSession();
    this.save(session);
    return session;
  },

  update(updates) {
    let session = this.load();
    if (!session) {
      session = this.getInitialSession();
    }

    const updated = {
      ...session,
      actionsCount: (session.actionsCount || 0) + (updates.actions || 0),
      emailsDeleted: (session.emailsDeleted || 0) + (updates.deleted || 0),
      storageReclaimed: (session.storageReclaimed || 0) + (updates.reclaimed || 0),
      unsubscribed: (session.unsubscribed || 0) + (updates.unsubscribed || 0)
    };

    if (updates.activity) {
      updated.activities = [
        {
          id: `activity_${Date.now()}`,
          timestamp: new Date().toISOString(),
          ...updates.activity
        },
        ...(session.activities || []).slice(0, 49)
      ];
    }

    this.save(updated);
    return updated;
  },

  end() {
    const session = this.load();
    if (session && session.actionsCount > 0) {
      previousSessionsStorage.add({
        ...session,
        endTime: new Date().toISOString()
      });
    }
    localStorage.removeItem(STORAGE_KEYS.CURRENT_SESSION);
    return session;
  },

  clear() {
    localStorage.removeItem(STORAGE_KEYS.CURRENT_SESSION);
  }
};

/**
 * Combined persistence API
 */
export const persistence = {
  // Scan results
  saveScanResults: scanResultsStorage.save.bind(scanResultsStorage),
  loadScanResults: scanResultsStorage.load.bind(scanResultsStorage),
  clearScanResults: scanResultsStorage.clear.bind(scanResultsStorage),
  hasScanResults: scanResultsStorage.hasResults.bind(scanResultsStorage),
  getLastScanTime: scanResultsStorage.getLastScanTime.bind(scanResultsStorage),

  // Lifetime stats
  loadLifetimeStats: lifetimeStatsStorage.load.bind(lifetimeStatsStorage),
  updateLifetimeStats: lifetimeStatsStorage.update.bind(lifetimeStatsStorage),

  // Cleanup history
  loadCleanupHistory: cleanupHistoryStorage.load.bind(cleanupHistoryStorage),
  addCleanupHistory: cleanupHistoryStorage.add.bind(cleanupHistoryStorage),

  // Sessions
  loadPreviousSessions: previousSessionsStorage.load.bind(previousSessionsStorage),
  startSession: currentSessionStorage.start.bind(currentSessionStorage),
  updateSession: currentSessionStorage.update.bind(currentSessionStorage),
  loadCurrentSession: currentSessionStorage.load.bind(currentSessionStorage),
  endSession: currentSessionStorage.end.bind(currentSessionStorage),

  // Clear all data
  clearAll() {
    scanResultsStorage.clear();
    lifetimeStatsStorage.clear();
    cleanupHistoryStorage.clear();
    previousSessionsStorage.clear();
    currentSessionStorage.clear();
  }
};

export default persistence;

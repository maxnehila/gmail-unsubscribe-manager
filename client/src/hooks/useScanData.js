import { useState, useCallback, useEffect, useRef } from 'react';
import { api } from '../services/api';
import { persistence } from '../services/persistence';

/**
 * Hook to manage unified scan data across the application.
 * Handles scan state, persistence, and provides data to all feature tabs.
 */
export function useScanData() {
  // Scan state
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(null);
  const [scanError, setScanError] = useState(null);

  // Scan results
  const [scanResults, setScanResults] = useState(null);
  const [lastScanTime, setLastScanTime] = useState(null);
  const [scanTimeRange, setScanTimeRange] = useState(null);

  // Loading state
  const [isLoading, setIsLoading] = useState(true);

  const pollingIntervalRef = useRef(null);

  /**
   * Stop polling
   */
  const stopPolling = useCallback(() => {
    if (pollingIntervalRef.current) {
      clearInterval(pollingIntervalRef.current);
      pollingIntervalRef.current = null;
    }
  }, []);

  /**
   * Start polling for scan progress
   */
  const startPolling = useCallback(() => {
    if (pollingIntervalRef.current) return;

    pollingIntervalRef.current = setInterval(async () => {
      try {
        const progress = await api.getFullScanProgress();
        setScanProgress(progress);

        if (progress.status === 'complete') {
          stopPolling();
          setIsScanning(false);

          // Fetch and store results
          const { results, lastScanTime: serverScanTime } = await api.getFullScanResults();
          if (results) {
            setScanResults(results);
            setLastScanTime(serverScanTime);
            setScanTimeRange(results.meta?.timeRange);
            persistence.saveScanResults(results);

            // Update lifetime stats
            persistence.updateLifetimeStats({
              scanDate: serverScanTime,
              incrementScans: true
            });
          }
        } else if (progress.status === 'error') {
          stopPolling();
          setIsScanning(false);
          setScanError(progress.message);
        } else if (progress.status === 'cancelled') {
          stopPolling();
          setIsScanning(false);
        }
      } catch (err) {
        console.error('Polling error:', err);
      }
    }, 1000);
  }, [stopPolling]);

  /**
   * Load persisted scan data on mount
   */
  useEffect(() => {
    const loadPersistedData = () => {
      const stored = persistence.loadScanResults();
      if (stored?.results) {
        setScanResults(stored.results);
        setLastScanTime(stored.savedAt);
        setScanTimeRange(stored.results.meta?.timeRange || null);
      }
      setIsLoading(false);
    };

    loadPersistedData();

    // Also start a session
    if (!persistence.loadCurrentSession()) {
      persistence.startSession();
    }
  }, []);

  /**
   * Check server for scan status on mount
   */
  useEffect(() => {
    const checkServerStatus = async () => {
      try {
        const status = await api.getFullScanStatus();
        if (status.isScanning) {
          setIsScanning(true);
          startPolling();
        } else if (status.hasResults && !scanResults) {
          // Server has results but we don't - fetch them
          const { results, lastScanTime: serverScanTime } = await api.getFullScanResults();
          if (results) {
            setScanResults(results);
            setLastScanTime(serverScanTime);
            persistence.saveScanResults(results);
          }
        }
      } catch (err) {
        // Server might not have scan data yet - that's okay
        console.log('No server scan data available:', err.message);
      }
    };

    checkServerStatus();
  }, [scanResults, startPolling]);

  /**
   * Start a new unified scan
   */
  const startScan = useCallback(async (timeRange = 'all') => {
    setIsScanning(true);
    setScanError(null);
    setScanProgress({
      status: 'starting',
      phase: 'initializing',
      processed: 0,
      total: 0,
      message: 'Initializing scan...'
    });

    try {
      await api.startFullScan(timeRange);
      startPolling();
    } catch (error) {
      setIsScanning(false);
      setScanError(error.message);
    }
  }, [startPolling]);

  /**
   * Cancel the current scan
   */
  const cancelScan = useCallback(async () => {
    try {
      await api.cancelFullScan();
      stopPolling();
      setIsScanning(false);
      setScanProgress(null);
    } catch (error) {
      console.error('Failed to cancel scan:', error);
    }
  }, [stopPolling]);

  /**
   * Clear scan results
   */
  const clearScanResults = useCallback(() => {
    setScanResults(null);
    setLastScanTime(null);
    setScanTimeRange(null);
    persistence.clearScanResults();
  }, []);

  /**
   * Get time since last scan in human readable format
   */
  const getTimeSinceLastScan = useCallback(() => {
    if (!lastScanTime) return null;

    const scanDate = new Date(lastScanTime);
    const now = new Date();
    const diffMs = now - scanDate;
    const diffMinutes = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMinutes / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMinutes < 1) return 'Just now';
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
  }, [lastScanTime]);

  /**
   * Check if we have scan data available
   */
  const hasScanData = Boolean(scanResults);

  /**
   * Get data for specific features
   */
  const getSubscriptions = useCallback(() => {
    return scanResults?.subscriptions || [];
  }, [scanResults]);

  const getCategories = useCallback(() => {
    return scanResults?.categories || { emailsByCategory: {}, stats: {} };
  }, [scanResults]);

  const getSenders = useCallback(() => {
    return scanResults?.senders || [];
  }, [scanResults]);

  const getInboxStats = useCallback(() => {
    return scanResults?.inbox || null;
  }, [scanResults]);

  const getScanMeta = useCallback(() => {
    return scanResults?.meta || null;
  }, [scanResults]);

  /**
   * Record a cleanup action
   */
  const recordCleanup = useCallback((action) => {
    persistence.addCleanupHistory(action);
    persistence.updateSession({
      actions: 1,
      deleted: action.emailsDeleted || 0,
      reclaimed: action.storageReclaimed || 0,
      unsubscribed: action.unsubscribed || 0,
      activity: {
        type: action.type,
        description: action.description,
        emailsAffected: action.emailsDeleted || 0,
        storageReclaimed: action.storageReclaimed || 0
      }
    });
    persistence.updateLifetimeStats({
      deleted: action.emailsDeleted || 0,
      reclaimed: action.storageReclaimed || 0,
      unsubscribed: action.unsubscribed || 0
    });
  }, []);

  /**
   * Update subscriptions in scan results (e.g., after unsubscribe/delete)
   */
  const updateSubscriptions = useCallback((updatedSubscriptions) => {
    if (!scanResults) return;

    const newResults = {
      ...scanResults,
      subscriptions: updatedSubscriptions
    };
    setScanResults(newResults);
    persistence.saveScanResults(newResults);
  }, [scanResults]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopPolling();
    };
  }, [stopPolling]);

  return {
    // State
    isScanning,
    isLoading,
    scanProgress,
    scanError,
    hasScanData,
    lastScanTime,
    scanTimeRange,

    // Actions
    startScan,
    cancelScan,
    clearScanResults,
    recordCleanup,
    updateSubscriptions,

    // Data getters
    getSubscriptions,
    getCategories,
    getSenders,
    getInboxStats,
    getScanMeta,
    getTimeSinceLastScan,

    // Raw results (for components that need everything)
    scanResults
  };
}

export default useScanData;

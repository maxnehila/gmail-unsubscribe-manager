import { useState, useCallback, useEffect, useRef } from 'react';
import { api } from '../services/api';

export function useSubscriptions() {
  const [subscriptions, setSubscriptions] = useState([]);
  const [scanProgress, setScanProgress] = useState(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState(null);
  const [hasScanned, setHasScanned] = useState(false);
  const [selected, setSelected] = useState(new Set());
  const [stats, setStats] = useState(null);
  const [undoAvailable, setUndoAvailable] = useState(false);
  const undoTimeoutRef = useRef(null);

  const startScan = useCallback(async (timeRange = 'all') => {
    setIsScanning(true);
    setScanError(null);
    setScanProgress({ status: 'starting', message: 'Initializing...' });

    try {
      await api.startScan(timeRange);

      // Poll for progress
      const pollProgress = async () => {
        try {
          const progress = await api.getScanProgress();
          setScanProgress(progress);

          if (progress.status === 'complete') {
            setIsScanning(false);
            setHasScanned(true);
            const subs = await api.getSubscriptions();
            setSubscriptions(subs);
            const statsData = await api.getStats();
            setStats(statsData);
          } else if (progress.status === 'error') {
            setIsScanning(false);
            setHasScanned(true);
            setScanError(progress.message || 'Scan failed');
            // Still try to get any partial results
            try {
              const subs = await api.getSubscriptions();
              if (subs.length > 0) {
                setSubscriptions(subs);
                const statsData = await api.getStats();
                setStats(statsData);
              }
            } catch (e) {
              console.error('Failed to get partial results:', e);
            }
          } else if (progress.status === 'cancelled') {
            setIsScanning(false);
            setHasScanned(true);
          } else {
            setTimeout(pollProgress, 1000);
          }
        } catch (error) {
          console.error('Progress poll error:', error);
          setIsScanning(false);
          setScanError('Lost connection to server');
        }
      };

      pollProgress();
    } catch (error) {
      console.error('Scan start failed:', error);
      setIsScanning(false);
      setScanError(error.message || 'Failed to start scan');
    }
  }, []);

  const clearError = useCallback(() => {
    setScanError(null);
  }, []);

  const resetScan = useCallback(() => {
    setSubscriptions([]);
    setHasScanned(false);
    setScanError(null);
    setScanProgress(null);
    setStats(null);
    setSelected(new Set());
  }, []);

  const cancelScan = useCallback(async () => {
    try {
      await api.cancelScan();
    } catch (error) {
      console.error('Cancel failed:', error);
    }
  }, []);

  const toggleSelect = useCallback((id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const selectAll = useCallback((ids) => {
    setSelected(new Set(ids));
  }, []);

  const selectNone = useCallback(() => {
    setSelected(new Set());
  }, []);

  const invertSelection = useCallback((allIds) => {
    setSelected((prev) => {
      const next = new Set();
      for (const id of allIds) {
        if (!prev.has(id)) {
          next.add(id);
        }
      }
      return next;
    });
  }, []);

  const keepSelected = useCallback(async () => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;

    try {
      await api.keepSenders(ids);
      setSubscriptions((prev) =>
        prev.map((s) => (ids.includes(s.id) ? { ...s, status: 'keep' } : s))
      );
      setSelected(new Set());
    } catch (error) {
      console.error('Keep failed:', error);
    }
  }, [selected]);

  const unsubscribeSelected = useCallback(async () => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;

    try {
      const result = await api.unsubscribe(ids);
      setSubscriptions((prev) =>
        prev.map((s) => {
          const res = result.results.find((r) => r.id === s.id);
          if (res) {
            return {
              ...s,
              status: res.success ? 'unsubscribed' : res.method === 'manual' ? 'manual_required' : s.status,
              unsubscribeUrl: res.url,
            };
          }
          return s;
        })
      );
      setSelected(new Set());
      return result;
    } catch (error) {
      console.error('Unsubscribe failed:', error);
    }
  }, [selected]);

  const deleteSelected = useCallback(async () => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;

    try {
      const result = await api.deleteEmails(ids);
      setSubscriptions((prev) =>
        prev.map((s) => (ids.includes(s.id) ? { ...s, status: 'deleted' } : s))
      );
      setSelected(new Set());

      // Enable undo for 30 seconds
      if (result.canUndo) {
        setUndoAvailable(true);
        if (undoTimeoutRef.current) {
          clearTimeout(undoTimeoutRef.current);
        }
        undoTimeoutRef.current = setTimeout(() => {
          setUndoAvailable(false);
        }, 30000);
      }

      // Update stats
      const statsData = await api.getStats();
      setStats(statsData);

      return result;
    } catch (error) {
      console.error('Delete failed:', error);
    }
  }, [selected]);

  const undoDelete = useCallback(async () => {
    try {
      await api.restoreEmails();
      setUndoAvailable(false);
      if (undoTimeoutRef.current) {
        clearTimeout(undoTimeoutRef.current);
      }
      // Refresh subscriptions
      const subs = await api.getSubscriptions();
      setSubscriptions(subs);
    } catch (error) {
      console.error('Undo failed:', error);
    }
  }, []);

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (undoTimeoutRef.current) {
        clearTimeout(undoTimeoutRef.current);
      }
    };
  }, []);

  return {
    subscriptions,
    scanProgress,
    isScanning,
    scanError,
    hasScanned,
    selected,
    stats,
    undoAvailable,
    startScan,
    cancelScan,
    clearError,
    resetScan,
    toggleSelect,
    selectAll,
    selectNone,
    invertSelection,
    keepSelected,
    unsubscribeSelected,
    deleteSelected,
    undoDelete,
  };
}

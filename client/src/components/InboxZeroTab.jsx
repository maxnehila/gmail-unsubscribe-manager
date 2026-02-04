import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../services/api';
import { CustomCleanupBuilder } from './CustomCleanupBuilder';
import { CleanupPreview } from './CleanupPreview';
import { CleanupProgress } from './CleanupProgress';

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function formatNumber(num) {
  if (!num) return '0';
  return num.toLocaleString();
}

const QUICK_ACTIONS = [
  {
    id: 'older-than-2yr',
    label: 'Delete older than 2 years',
    description: 'Remove emails from 2+ years ago',
    color: '#ef4444',
    criteria: { olderThanDays: 730 }
  },
  {
    id: 'older-than-1yr',
    label: 'Delete older than 1 year',
    description: 'Remove emails from 1+ year ago',
    color: '#f97316',
    criteria: { olderThanDays: 365 }
  },
  {
    id: 'older-than-6mo',
    label: 'Delete older than 6 months',
    description: 'Remove emails from 6+ months ago',
    color: '#eab308',
    criteria: { olderThanDays: 180 }
  },
  {
    id: 'unread-older-than-90d',
    label: 'Delete unread older than 90 days',
    description: 'Emails you never opened',
    color: '#8b5cf6',
    criteria: { olderThanDays: 90, readStatus: 'unread' }
  },
  {
    id: 'large-attachments',
    label: 'Delete emails with attachments >10MB',
    description: 'Large attachments taking up space',
    color: '#06b6d4',
    criteria: { minAttachmentSize: 10 }
  },
  {
    id: 'old-large-attachments',
    label: 'Delete attachments >5MB older than 1 year',
    description: 'Old large attachments',
    color: '#14b8a6',
    criteria: { olderThanDays: 365, minAttachmentSize: 5 }
  }
];

export function InboxZeroTab({ onNavigate }) {
  const [stats, setStats] = useState(null);
  const [quickActionStats, setQuickActionStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [view, setView] = useState('main'); // main, preview, progress
  const [previewData, setPreviewData] = useState(null);
  const [progressData, setProgressData] = useState(null);
  const [selectedAction, setSelectedAction] = useState(null);
  const [undoToast, setUndoToast] = useState(null);
  const undoTimeoutRef = useRef(null);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getInboxStats();
      setStats(data);
      setQuickActionStats(data.quickActions || {});
    } catch (err) {
      console.error('Failed to load inbox stats:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const handleQuickAction = async (action) => {
    setSelectedAction(action);
    setView('preview');
    try {
      const preview = await api.previewCleanup(action.criteria, 500);
      setPreviewData({
        ...preview,
        actionLabel: action.label
      });
    } catch (err) {
      setError(err.message);
      setView('main');
    }
  };

  const handleCustomCleanup = async (criteria) => {
    setSelectedAction({ id: 'custom', label: 'Custom Cleanup', criteria });
    setView('preview');
    try {
      const preview = await api.previewCleanup(criteria, 500);
      setPreviewData({
        ...preview,
        actionLabel: 'Custom Cleanup'
      });
    } catch (err) {
      setError(err.message);
      setView('main');
    }
  };

  const handleConfirmCleanup = async (selectedIds) => {
    if (!selectedIds || selectedIds.length === 0) {
      setView('main');
      return;
    }

    setView('progress');
    setProgressData({
      status: 'starting',
      processed: 0,
      total: selectedIds.length,
      deleted: 0,
      reclaimedStorage: 0
    });

    try {
      await api.startCleanup(selectedIds, selectedAction?.criteria);

      // Poll for progress
      const pollProgress = async () => {
        try {
          const progress = await api.getCleanupProgress();
          setProgressData(progress);

          if (progress.status === 'complete') {
            // Show undo toast
            if (progress.canUndo) {
              showUndoToast(progress.cleanupId, progress.deleted, progress.undoExpiresAt);
            }
            // Refresh stats after a short delay
            setTimeout(() => {
              loadStats();
              setView('main');
            }, 2000);
          } else if (progress.status === 'error') {
            setError(progress.message);
            setTimeout(() => setView('main'), 2000);
          } else if (progress.status === 'cancelled') {
            setTimeout(() => {
              loadStats();
              setView('main');
            }, 1500);
          } else {
            setTimeout(pollProgress, 500);
          }
        } catch (err) {
          console.error('Progress poll error:', err);
        }
      };

      pollProgress();
    } catch (err) {
      setError(err.message);
      setView('main');
    }
  };

  const handleCancelCleanup = async () => {
    try {
      await api.cancelCleanup();
    } catch (err) {
      console.error('Cancel error:', err);
    }
  };

  const showUndoToast = (cleanupId, deletedCount, expiresAt) => {
    if (undoTimeoutRef.current) {
      clearTimeout(undoTimeoutRef.current);
    }

    setUndoToast({
      cleanupId,
      deletedCount,
      expiresAt,
      timeRemaining: Math.max(0, expiresAt - Date.now())
    });

    // Update countdown
    const updateCountdown = () => {
      const remaining = Math.max(0, expiresAt - Date.now());
      if (remaining <= 0) {
        setUndoToast(null);
        return;
      }
      setUndoToast(prev => prev ? { ...prev, timeRemaining: remaining } : null);
      undoTimeoutRef.current = setTimeout(updateCountdown, 1000);
    };

    undoTimeoutRef.current = setTimeout(updateCountdown, 1000);
  };

  const handleUndo = async () => {
    if (!undoToast?.cleanupId) return;

    try {
      const result = await api.undoCleanup(undoToast.cleanupId);
      if (result.success) {
        setUndoToast(null);
        if (undoTimeoutRef.current) {
          clearTimeout(undoTimeoutRef.current);
        }
        loadStats();
      }
    } catch (err) {
      console.error('Undo error:', err);
    }
  };

  if (loading) {
    return (
      <div className="inbox-zero loading">
        <h3>Loading inbox stats...</h3>
      </div>
    );
  }

  if (error && view === 'main') {
    return (
      <div className="inbox-zero error">
        <h3>Error loading inbox</h3>
        <p className="error-message">{error}</p>
        <button onClick={loadStats} className="btn btn-primary">
          Retry
        </button>
      </div>
    );
  }

  if (view === 'preview' && previewData) {
    return (
      <CleanupPreview
        data={previewData}
        onConfirm={handleConfirmCleanup}
        onCancel={() => setView('main')}
      />
    );
  }

  if (view === 'progress') {
    return (
      <CleanupProgress
        progress={progressData}
        onCancel={handleCancelCleanup}
      />
    );
  }

  return (
    <div className="inbox-zero">
      {/* Inbox Stats Section */}
      <div className="inbox-stats-section">
        <h3>Inbox Snapshot</h3>
        <div className="inbox-stats-grid">
          <div className="inbox-stat-card">
            <div className="stat-value">{formatNumber(stats?.totalEmails)}</div>
            <div className="stat-label">Total Emails</div>
          </div>
          <div className="inbox-stat-card">
            <div className="stat-value unread">{formatNumber(stats?.unreadCount)}</div>
            <div className="stat-label">Unread</div>
          </div>
          <div className="inbox-stat-card">
            <div className="stat-value old">{formatNumber(stats?.olderThanYear)}</div>
            <div className="stat-label">Older than 1 Year</div>
          </div>
          <div className="inbox-stat-card">
            <div className="stat-value storage">{formatBytes(stats?.storageUsed || 0)}</div>
            <div className="stat-label">Storage Used</div>
          </div>
        </div>
      </div>

      {/* Quick Actions Section */}
      <div className="quick-actions-section">
        <div className="section-header-with-link">
          <div>
            <h3>Quick Actions</h3>
            <p className="section-description">Pre-configured cleanups to quickly free up space</p>
          </div>
          {onNavigate && (
            <button
              className="cross-nav-link"
              onClick={() => onNavigate('categories')}
            >
              🏷️ Review by category
            </button>
          )}
        </div>
        <div className="quick-actions-grid">
          {QUICK_ACTIONS.map((action) => {
            const actionStat = quickActionStats[action.id] || {};
            return (
              <button
                key={action.id}
                className="quick-action-card"
                onClick={() => handleQuickAction(action)}
                style={{ borderLeftColor: action.color }}
              >
                <div className="quick-action-header">
                  <span className="quick-action-label">{action.label}</span>
                </div>
                <div className="quick-action-description">{action.description}</div>
                <div className="quick-action-stats">
                  <span className="email-count">
                    {formatNumber(actionStat.count)} emails
                  </span>
                  {actionStat.count > 0 && (
                    <span className="storage-estimate">
                      ~{formatBytes((actionStat.count || 0) * 50000)}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Cleanup Builder Section */}
      <div className="custom-cleanup-section">
        <h3>Custom Cleanup</h3>
        <p className="section-description">Build your own cleanup criteria</p>
        <CustomCleanupBuilder onPreview={handleCustomCleanup} />
      </div>

      {/* Undo Toast */}
      {undoToast && (
        <div className="undo-toast inbox-undo">
          <span>
            {undoToast.deletedCount} emails moved to trash
            ({Math.ceil(undoToast.timeRemaining / 1000)}s)
          </span>
          <button onClick={handleUndo} className="btn btn-small">
            Undo
          </button>
        </div>
      )}
    </div>
  );
}

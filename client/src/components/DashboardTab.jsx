import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../services/api';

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

function formatDuration(ms) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) {
    return `${hours}h ${minutes % 60}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  }
  return `${seconds}s`;
}

function formatTimeAgo(timestamp) {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);

  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export function DashboardTab({ onNavigate }) {
  const [lifetimeStats, setLifetimeStats] = useState(null);
  const [sessionStats, setSessionStats] = useState(null);
  const [quickActions, setQuickActions] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const refreshIntervalRef = useRef(null);

  const loadData = useCallback(async () => {
    try {
      const [lifetime, session, quick, activity] = await Promise.all([
        api.getLifetimeStats(),
        api.getSessionStats(),
        api.getQuickActions(),
        api.getActivityFeed()
      ]);

      setLifetimeStats(lifetime);
      setSessionStats(session);
      setQuickActions(quick.quickActions || []);
      setActivities(activity.activities || []);
      setError(null);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();

    // Refresh every 30 seconds
    refreshIntervalRef.current = setInterval(loadData, 30000);

    return () => {
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current);
      }
    };
  }, [loadData]);

  const handleQuickAction = (action) => {
    if (action.targetTab) {
      onNavigate(action.targetTab, {
        filter: action.targetFilter,
        action: action.targetAction
      });
    }
  };

  const handleUndo = async (activity) => {
    if (!activity.undoId || !activity.canUndo) return;

    try {
      await api.undoCleanup(activity.undoId);
      loadData(); // Refresh data
    } catch (err) {
      console.error('Undo failed:', err);
    }
  };

  if (loading) {
    return (
      <div className="dashboard loading">
        <h3>Loading dashboard...</h3>
      </div>
    );
  }

  return (
    <div className="dashboard">
      {/* Lifetime Stats Section */}
      <section className="dashboard-section lifetime-stats">
        <h3>Lifetime Stats</h3>
        <div className="stats-grid">
          <div className="stat-card lifetime">
            <div className="stat-icon">📧</div>
            <div className="stat-content">
              <div className="stat-value">{formatNumber(lifetimeStats?.totalSendersUnsubscribed)}</div>
              <div className="stat-label">Senders Unsubscribed</div>
            </div>
          </div>
          <div className="stat-card lifetime">
            <div className="stat-icon">🗑️</div>
            <div className="stat-content">
              <div className="stat-value">{formatNumber(lifetimeStats?.totalEmailsDeleted)}</div>
              <div className="stat-label">Emails Deleted</div>
            </div>
          </div>
          <div className="stat-card lifetime">
            <div className="stat-icon">💾</div>
            <div className="stat-content">
              <div className="stat-value">{formatBytes(lifetimeStats?.totalStorageReclaimed || 0)}</div>
              <div className="stat-label">Storage Reclaimed</div>
            </div>
          </div>
          <div className="stat-card lifetime highlight">
            <div className="stat-icon">📉</div>
            <div className="stat-content">
              <div className="stat-value">~{formatNumber(lifetimeStats?.estimatedMonthlyReduction)}</div>
              <div className="stat-label">Emails/Month Reduced</div>
            </div>
          </div>
        </div>
      </section>

      {/* Session Stats Section */}
      <section className="dashboard-section session-stats">
        <h3>This Session</h3>
        <div className="session-stats-bar">
          <div className="session-stat">
            <span className="session-value">{formatNumber(sessionStats?.actionsCount)}</span>
            <span className="session-label">actions taken</span>
          </div>
          <div className="session-stat">
            <span className="session-value">{formatNumber(sessionStats?.emailsCleaned)}</span>
            <span className="session-label">emails cleaned</span>
          </div>
          <div className="session-stat">
            <span className="session-value">{formatBytes(sessionStats?.storageReclaimed || 0)}</span>
            <span className="session-label">storage reclaimed</span>
          </div>
          <div className="session-stat">
            <span className="session-value">{formatDuration(sessionStats?.sessionDuration || 0)}</span>
            <span className="session-label">session time</span>
          </div>
        </div>
      </section>

      {/* Quick Actions Section */}
      {quickActions.length > 0 && (
        <section className="dashboard-section quick-actions">
          <h3>Quick Actions</h3>
          <div className="quick-actions-cards">
            {quickActions.map((action) => (
              <button
                key={action.id}
                className="quick-action-card dashboard"
                onClick={() => handleQuickAction(action)}
                style={{ borderLeftColor: action.color }}
              >
                <div className="action-count" style={{ color: action.color }}>
                  {formatNumber(action.count)}
                </div>
                <div className="action-label">{action.label}</div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Activity Feed Section */}
      <section className="dashboard-section activity-feed">
        <h3>Recent Activity</h3>
        {activities.length === 0 ? (
          <div className="empty-activity">
            <p>No recent activity. Start by scanning your inbox!</p>
          </div>
        ) : (
          <div className="activity-list">
            {activities.map((activity) => (
              <div key={activity.id} className="activity-item">
                <div className="activity-icon">
                  {activity.type === 'unsubscribe' && '📧'}
                  {activity.type === 'delete' && '🗑️'}
                  {activity.type === 'cleanup' && '✨'}
                  {activity.type === 'block' && '🚫'}
                  {!['unsubscribe', 'delete', 'cleanup', 'block'].includes(activity.type) && '📋'}
                </div>
                <div className="activity-content">
                  <div className="activity-description">{activity.description}</div>
                  <div className="activity-meta">
                    <span className="activity-time">{formatTimeAgo(activity.timestamp)}</span>
                    {activity.emailsAffected > 0 && (
                      <span className="activity-stat">{activity.emailsAffected} emails</span>
                    )}
                    {activity.storageReclaimed > 0 && (
                      <span className="activity-stat">{formatBytes(activity.storageReclaimed)}</span>
                    )}
                  </div>
                </div>
                {activity.canUndo && (
                  <button
                    className="btn btn-small btn-undo"
                    onClick={() => handleUndo(activity)}
                  >
                    Undo ({Math.ceil(activity.undoTimeRemaining / 1000)}s)
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Cross-Feature Links */}
      <section className="dashboard-section cross-links">
        <h3>Explore</h3>
        <div className="cross-links-grid">
          <button
            className="cross-link-card"
            onClick={() => onNavigate('subscriptions')}
          >
            <span className="link-icon">📬</span>
            <span className="link-label">Manage Subscriptions</span>
            <span className="link-description">Unsubscribe from unwanted emails</span>
          </button>
          <button
            className="cross-link-card"
            onClick={() => onNavigate('categories')}
          >
            <span className="link-icon">🏷️</span>
            <span className="link-label">Browse Categories</span>
            <span className="link-description">Review emails by category</span>
          </button>
          <button
            className="cross-link-card"
            onClick={() => onNavigate('senders')}
          >
            <span className="link-icon">👤</span>
            <span className="link-label">Audit Senders</span>
            <span className="link-description">Analyze sender engagement</span>
          </button>
          <button
            className="cross-link-card"
            onClick={() => onNavigate('inbox-zero')}
          >
            <span className="link-icon">✨</span>
            <span className="link-label">Inbox Zero</span>
            <span className="link-description">Clean up your inbox</span>
          </button>
        </div>
      </section>

      {error && (
        <div className="dashboard-error">
          <p>{error}</p>
          <button onClick={loadData} className="btn btn-secondary">Retry</button>
        </div>
      )}
    </div>
  );
}

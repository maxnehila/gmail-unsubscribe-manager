import { useState, useEffect, useRef, useMemo } from 'react';
import { useScan } from '../context/ScanContext';
import { persistence } from '../services/persistence';
import { ScanProgressModal } from './ScanProgressModal';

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
  if (!timestamp) return 'Never';
  const date = new Date(timestamp);
  const seconds = Math.floor((Date.now() - date) / 1000);

  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

function formatDate(timestamp) {
  if (!timestamp) return '';
  return new Date(timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

export function DashboardTab({ onNavigate }) {
  const {
    isScanning,
    hasScanData,
    startScan,
    getTimeSinceLastScan,
    getScanMeta
  } = useScan();

  const [showScanModal, setShowScanModal] = useState(false);
  const [timeRange, setTimeRange] = useState('all');
  const [expandedSession, setExpandedSession] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const refreshIntervalRef = useRef(null);
  const prevIsScanningRef = useRef(false);

  // Load persisted data using useMemo to avoid recalculating on every render
  const persistedData = useMemo(() => {
    const stats = persistence.loadLifetimeStats();
    const sessions = persistence.loadPreviousSessions();
    const session = persistence.loadCurrentSession();
    const history = persistence.loadCleanupHistory();
    return { stats, sessions, session, history };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  const { stats: lifetimeStats, sessions: previousSessions, session: currentSession, history: cleanupHistory } = persistedData;

  // Calculate session duration in effect to avoid impure function warning during render
  const [sessionDuration, setSessionDuration] = useState(0);

  useEffect(() => {
    if (currentSession) {
      setSessionDuration(Date.now() - new Date(currentSession.startTime).getTime());
    } else {
      setSessionDuration(0);
    }
  }, [currentSession, refreshKey]);

  // Periodic refresh using key update
  useEffect(() => {
    refreshIntervalRef.current = setInterval(() => {
      setRefreshKey(k => k + 1);
    }, 10000);

    return () => {
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current);
      }
    };
  }, []);

  // Track scanning state changes to show modal
  if (isScanning && !prevIsScanningRef.current && !showScanModal) {
    setShowScanModal(true);
  }
  prevIsScanningRef.current = isScanning;

  // Suppress unused variable warning for refresh key
  void refreshKey;

  const handleStartScan = async () => {
    setShowScanModal(true);
    await startScan(timeRange);
  };

  const handleScanModalClose = () => {
    setShowScanModal(false);
    setRefreshKey(k => k + 1); // Trigger refresh after scan
  };

  const scanMeta = getScanMeta();

  // Welcome state - no scan data exists
  if (!hasScanData && !isScanning) {
    return (
      <div className="dashboard welcome-state">
        <div className="welcome-hero">
          <h2>Welcome to Gmail Unsubscribe Manager</h2>
          <p>Take control of your inbox by managing subscriptions, analyzing senders, and cleaning up clutter.</p>
        </div>

        <div className="first-scan-section">
          <h3>Start Your First Scan</h3>
          <p>Choose a time range to analyze your emails:</p>

          <div className="time-range-options">
            <label className={timeRange === '30days' ? 'selected' : ''}>
              <input
                type="radio"
                name="timeRange"
                value="30days"
                checked={timeRange === '30days'}
                onChange={(e) => setTimeRange(e.target.value)}
              />
              <span className="option-label">Last 30 days</span>
              <span className="option-desc">Quick scan</span>
            </label>
            <label className={timeRange === '6months' ? 'selected' : ''}>
              <input
                type="radio"
                name="timeRange"
                value="6months"
                checked={timeRange === '6months'}
                onChange={(e) => setTimeRange(e.target.value)}
              />
              <span className="option-label">Last 6 months</span>
              <span className="option-desc">Recommended</span>
            </label>
            <label className={timeRange === '1year' ? 'selected' : ''}>
              <input
                type="radio"
                name="timeRange"
                value="1year"
                checked={timeRange === '1year'}
                onChange={(e) => setTimeRange(e.target.value)}
              />
              <span className="option-label">Last year</span>
              <span className="option-desc">Comprehensive</span>
            </label>
            <label className={timeRange === 'all' ? 'selected' : ''}>
              <input
                type="radio"
                name="timeRange"
                value="all"
                checked={timeRange === 'all'}
                onChange={(e) => setTimeRange(e.target.value)}
              />
              <span className="option-label">All time</span>
              <span className="option-desc">Full analysis</span>
            </label>
          </div>

          <button onClick={handleStartScan} className="btn btn-primary btn-large">
            Start Scan
          </button>
        </div>

        {/* Show previous sessions if any */}
        {previousSessions.length > 0 && (
          <section className="dashboard-section previous-sessions">
            <h3>Previous Sessions</h3>
            <div className="sessions-list">
              {previousSessions.slice(0, 5).map((session) => (
                <div key={session.id} className="session-card">
                  <div className="session-date">{formatDate(session.startTime)}</div>
                  <div className="session-stats">
                    <span>{formatNumber(session.actionsCount)} actions</span>
                    <span>{formatNumber(session.emailsDeleted)} emails deleted</span>
                    <span>{formatBytes(session.storageReclaimed)} reclaimed</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {showScanModal && <ScanProgressModal onClose={handleScanModalClose} />}
      </div>
    );
  }

  // Main dashboard with scan data
  return (
    <div className="dashboard">
      {/* Scan Summary */}
      <section className="dashboard-section scan-summary">
        <div className="scan-info">
          <h3>Scan Results</h3>
          <div className="scan-meta">
            <span className="scan-time">Last scanned: {getTimeSinceLastScan() || 'Never'}</span>
            {scanMeta && (
              <>
                <span className="scan-emails">{formatNumber(scanMeta.totalEmailsScanned)} emails analyzed</span>
                <span className="scan-duration">Took {formatDuration(scanMeta.scanDuration)}</span>
              </>
            )}
          </div>
        </div>
        <button onClick={handleStartScan} className="btn btn-secondary">
          New Scan
        </button>
      </section>

      {/* Lifetime Stats Section */}
      <section className="dashboard-section lifetime-stats">
        <h3>Lifetime Stats</h3>
        <div className="stats-grid">
          <div className="stat-card lifetime">
            <div className="stat-icon">📧</div>
            <div className="stat-content">
              <div className="stat-value">{formatNumber(lifetimeStats?.totalUnsubscribed)}</div>
              <div className="stat-label">Senders Unsubscribed</div>
            </div>
          </div>
          <div className="stat-card lifetime">
            <div className="stat-icon">🗑️</div>
            <div className="stat-content">
              <div className="stat-value">{formatNumber(lifetimeStats?.totalDeleted)}</div>
              <div className="stat-label">Emails Deleted</div>
            </div>
          </div>
          <div className="stat-card lifetime">
            <div className="stat-icon">💾</div>
            <div className="stat-content">
              <div className="stat-value">{formatBytes(lifetimeStats?.totalReclaimed || 0)}</div>
              <div className="stat-label">Storage Reclaimed</div>
            </div>
          </div>
          <div className="stat-card lifetime highlight">
            <div className="stat-icon">📊</div>
            <div className="stat-content">
              <div className="stat-value">{formatNumber(lifetimeStats?.totalScans)}</div>
              <div className="stat-label">Total Scans</div>
            </div>
          </div>
        </div>
      </section>

      {/* Current Session Stats */}
      {currentSession && (
        <section className="dashboard-section session-stats">
          <h3>This Session</h3>
          <div className="session-stats-bar">
            <div className="session-stat">
              <span className="session-value">{formatNumber(currentSession.actionsCount)}</span>
              <span className="session-label">actions taken</span>
            </div>
            <div className="session-stat">
              <span className="session-value">{formatNumber(currentSession.emailsDeleted)}</span>
              <span className="session-label">emails cleaned</span>
            </div>
            <div className="session-stat">
              <span className="session-value">{formatBytes(currentSession.storageReclaimed || 0)}</span>
              <span className="session-label">storage reclaimed</span>
            </div>
            <div className="session-stat">
              <span className="session-value">{formatDuration(sessionDuration)}</span>
              <span className="session-label">session time</span>
            </div>
          </div>
        </section>
      )}

      {/* Quick Stats from Scan */}
      {scanMeta?.stats && (
        <section className="dashboard-section quick-stats">
          <h3>Quick Overview</h3>
          <div className="quick-stats-grid">
            <button
              className="quick-stat-card"
              onClick={() => onNavigate('subscriptions')}
            >
              <div className="stat-number">{formatNumber(scanMeta.stats.subscriptionCount)}</div>
              <div className="stat-label">Subscriptions</div>
            </button>
            <button
              className="quick-stat-card"
              onClick={() => onNavigate('categories')}
            >
              <div className="stat-number">{formatNumber(scanMeta.stats.categoryCount)}</div>
              <div className="stat-label">Categories</div>
            </button>
            <button
              className="quick-stat-card"
              onClick={() => onNavigate('senders')}
            >
              <div className="stat-number">{formatNumber(scanMeta.stats.senderCount)}</div>
              <div className="stat-label">Senders</div>
            </button>
            <button
              className="quick-stat-card"
              onClick={() => onNavigate('inbox-zero')}
            >
              <div className="stat-number">{formatNumber(scanMeta.stats.totalEmails)}</div>
              <div className="stat-label">Emails Scanned</div>
            </button>
          </div>
        </section>
      )}

      {/* Recent Activity / Cleanup History */}
      {cleanupHistory.length > 0 && (
        <section className="dashboard-section activity-feed">
          <h3>Recent Activity</h3>
          <div className="activity-list">
            {cleanupHistory.slice(0, 10).map((activity) => (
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
                    {activity.emailsDeleted > 0 && (
                      <span className="activity-stat">{activity.emailsDeleted} emails</span>
                    )}
                    {activity.storageReclaimed > 0 && (
                      <span className="activity-stat">{formatBytes(activity.storageReclaimed)}</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Previous Sessions */}
      {previousSessions.length > 0 && (
        <section className="dashboard-section previous-sessions">
          <h3>Previous Sessions</h3>
          <div className="sessions-list">
            {previousSessions.map((session) => (
              <div
                key={session.id}
                className={`session-card ${expandedSession === session.id ? 'expanded' : ''}`}
              >
                <div
                  className="session-header"
                  onClick={() => setExpandedSession(expandedSession === session.id ? null : session.id)}
                >
                  <div className="session-date">{formatDate(session.startTime)}</div>
                  <div className="session-summary">
                    <span>{formatNumber(session.actionsCount)} actions</span>
                    <span>{formatNumber(session.emailsDeleted)} emails</span>
                    <span>{formatBytes(session.storageReclaimed)}</span>
                  </div>
                  <span className="expand-icon">{expandedSession === session.id ? '▼' : '▶'}</span>
                </div>
                {expandedSession === session.id && session.activities && (
                  <div className="session-details">
                    {session.activities.length === 0 ? (
                      <p className="no-activities">No detailed activity recorded</p>
                    ) : (
                      <ul className="session-activities">
                        {session.activities.map((activity, idx) => (
                          <li key={idx}>
                            <span className="activity-type">{activity.type}</span>
                            <span className="activity-desc">{activity.description}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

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

      {showScanModal && <ScanProgressModal onClose={handleScanModalClose} />}
    </div>
  );
}

export default DashboardTab;

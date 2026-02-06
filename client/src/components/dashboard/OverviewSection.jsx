import { useMemo } from 'react';
import { useScan } from '../../context/ScanContext';
import { persistence } from '../../services/persistence';

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function formatNumber(num) {
  if (!num) return '0';
  return num.toLocaleString();
}

export function OverviewSection({ onNavigate, onStartScan }) {
  const {
    hasScanData,
    getSubscriptions,
    getSenders,
    getCategories,
    getTimeSinceLastScan,
    startScan,
    isScanning
  } = useScan();

  const handleStartScan = (timeRange) => {
    startScan(timeRange);
    onStartScan?.();
  };

  const overviewData = useMemo(() => {
    const lifetimeStats = persistence.loadLifetimeStats();

    if (!hasScanData) {
      return {
        subscriptions: 0,
        senders: 0,
        categories: 0,
        totalEmails: 0,
        storageUsed: 0,
        lifetimeStats
      };
    }

    const subscriptions = getSubscriptions();
    const senders = getSenders();
    const categories = getCategories();

    const totalEmails = subscriptions.reduce((sum, s) => sum + (s.emailCount || 0), 0);
    const storageUsed = subscriptions.reduce((sum, s) => sum + (s.storageSizeBytes || 0), 0);
    const categoryCount = Object.keys(categories?.stats || {}).filter(k => k !== 'total').length;

    return {
      subscriptions: subscriptions.length,
      senders: senders.length,
      categories: categoryCount,
      totalEmails,
      storageUsed,
      lifetimeStats
    };
  }, [hasScanData, getSubscriptions, getSenders, getCategories]);

  const lastScanTime = getTimeSinceLastScan?.() || 'Never';

  if (!hasScanData) {
    return (
      <div className="overview-section">
        <div className="welcome-card">
          <h2>Welcome to Gmail Manager</h2>
          <p>Start a scan to analyze your inbox and discover cleanup opportunities.</p>

          <div className="scan-options">
            <h4>Scan time range:</h4>
            <div className="time-range-buttons">
              <button
                className="btn btn-outline"
                onClick={() => handleStartScan('30days')}
                disabled={isScanning}
              >
                Last 30 days
              </button>
              <button
                className="btn btn-outline"
                onClick={() => handleStartScan('6months')}
                disabled={isScanning}
              >
                Last 6 months
              </button>
              <button
                className="btn btn-outline"
                onClick={() => handleStartScan('1year')}
                disabled={isScanning}
              >
                Last year
              </button>
              <button
                className="btn btn-primary"
                onClick={() => handleStartScan('all')}
                disabled={isScanning}
              >
                All time
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="overview-section">
      <div className="overview-header">
        <div className="scan-status">
          <span className="scan-label">Last scan:</span>
          <span className="scan-time">{lastScanTime}</span>
          <button
            className="btn btn-small btn-outline"
            onClick={() => handleStartScan('all')}
            disabled={isScanning}
          >
            {isScanning ? 'Scanning...' : 'Rescan'}
          </button>
        </div>
      </div>

      <div className="overview-grid">
        <div
          className="overview-card clickable"
          onClick={() => onNavigate('subscriptions')}
        >
          <div className="overview-card-icon">📬</div>
          <div className="overview-card-content">
            <div className="overview-card-value">{formatNumber(overviewData.subscriptions)}</div>
            <div className="overview-card-label">Subscriptions</div>
          </div>
          <div className="overview-card-arrow">→</div>
        </div>

        <div
          className="overview-card clickable"
          onClick={() => onNavigate('senders')}
        >
          <div className="overview-card-icon">👤</div>
          <div className="overview-card-content">
            <div className="overview-card-value">{formatNumber(overviewData.senders)}</div>
            <div className="overview-card-label">Unique Senders</div>
          </div>
          <div className="overview-card-arrow">→</div>
        </div>

        <div
          className="overview-card clickable"
          onClick={() => onNavigate('categories')}
        >
          <div className="overview-card-icon">🏷️</div>
          <div className="overview-card-content">
            <div className="overview-card-value">{formatNumber(overviewData.categories)}</div>
            <div className="overview-card-label">Categories</div>
          </div>
          <div className="overview-card-arrow">→</div>
        </div>

        <div className="overview-card">
          <div className="overview-card-icon">📧</div>
          <div className="overview-card-content">
            <div className="overview-card-value">{formatNumber(overviewData.totalEmails)}</div>
            <div className="overview-card-label">Total Emails</div>
          </div>
        </div>

        <div className="overview-card">
          <div className="overview-card-icon">💾</div>
          <div className="overview-card-content">
            <div className="overview-card-value">{formatBytes(overviewData.storageUsed)}</div>
            <div className="overview-card-label">Storage Used</div>
          </div>
        </div>
      </div>

      <div className="lifetime-stats">
        <h3>Lifetime Stats</h3>
        <div className="lifetime-grid">
          <div className="lifetime-stat">
            <span className="lifetime-value">{formatNumber(overviewData.lifetimeStats.totalUnsubscribed)}</span>
            <span className="lifetime-label">Unsubscribed</span>
          </div>
          <div className="lifetime-stat">
            <span className="lifetime-value">{formatNumber(overviewData.lifetimeStats.totalDeleted)}</span>
            <span className="lifetime-label">Emails Deleted</span>
          </div>
          <div className="lifetime-stat">
            <span className="lifetime-value">{formatBytes(overviewData.lifetimeStats.totalReclaimed)}</span>
            <span className="lifetime-label">Storage Freed</span>
          </div>
          <div className="lifetime-stat">
            <span className="lifetime-value">{formatNumber(overviewData.lifetimeStats.totalScans)}</span>
            <span className="lifetime-label">Total Scans</span>
          </div>
        </div>
      </div>
    </div>
  );
}

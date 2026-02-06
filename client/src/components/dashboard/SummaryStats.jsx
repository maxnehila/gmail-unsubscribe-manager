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
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
  return num.toLocaleString();
}

export function SummaryStats() {
  const { getSubscriptions, hasScanData } = useScan();

  const stats = useMemo(() => {
    const lifetimeStats = persistence.loadLifetimeStats();

    if (!hasScanData) {
      return {
        totalEmails: 0,
        storageUsed: 0,
        emailsDeleted: lifetimeStats.totalDeleted || 0,
        subscriptionsRemoved: lifetimeStats.totalUnsubscribed || 0,
        storageReclaimed: lifetimeStats.totalReclaimed || 0
      };
    }

    const subscriptions = getSubscriptions();

    const totalEmails = subscriptions.reduce((sum, s) => sum + (s.emailCount || 0), 0);
    const storageUsed = subscriptions.reduce((sum, s) => sum + (s.storageSizeBytes || 0), 0);

    return {
      totalEmails,
      storageUsed,
      emailsDeleted: lifetimeStats.totalDeleted || 0,
      subscriptionsRemoved: lifetimeStats.totalUnsubscribed || 0,
      storageReclaimed: lifetimeStats.totalReclaimed || 0
    };
  }, [hasScanData, getSubscriptions]);

  return (
    <div className="summary-stats">
      <div className="stat-card">
        <div className="stat-icon">📧</div>
        <div className="stat-content">
          <div className="stat-value">{formatNumber(stats.totalEmails)}</div>
          <div className="stat-label">Total Emails</div>
        </div>
      </div>

      <div className="stat-card">
        <div className="stat-icon">💾</div>
        <div className="stat-content">
          <div className="stat-value">{formatBytes(stats.storageUsed)}</div>
          <div className="stat-label">Storage Used</div>
        </div>
      </div>

      <div className="stat-card stat-success">
        <div className="stat-icon">🗑️</div>
        <div className="stat-content">
          <div className="stat-value">{formatNumber(stats.emailsDeleted)}</div>
          <div className="stat-label">Emails Deleted</div>
        </div>
      </div>

      <div className="stat-card stat-success">
        <div className="stat-icon">📭</div>
        <div className="stat-content">
          <div className="stat-value">{formatNumber(stats.subscriptionsRemoved)}</div>
          <div className="stat-label">Unsubscribed</div>
        </div>
      </div>
    </div>
  );
}

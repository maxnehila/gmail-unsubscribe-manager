function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

export function StatsOverview({ stats }) {
  if (!stats) return null;

  return (
    <div className="stats-overview">
      <div className="stat-card">
        <div className="stat-value">{stats.subscriptionCount}</div>
        <div className="stat-label">Subscriptions Detected</div>
      </div>
      <div className="stat-card">
        <div className="stat-value">{stats.totalEmails?.toLocaleString()}</div>
        <div className="stat-label">Total Emails Scanned</div>
      </div>
      <div className="stat-card">
        <div className="stat-value">{stats.uniqueSenders}</div>
        <div className="stat-label">Unique Senders</div>
      </div>
      <div className="stat-card">
        <div className="stat-value">{formatBytes(stats.storageUsed)}</div>
        <div className="stat-label">Storage Used</div>
      </div>
    </div>
  );
}

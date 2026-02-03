import { api } from '../services/api';

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

export function SummaryScreen({ results, onDismiss }) {
  const {
    unsubscribed = 0,
    manualRequired = 0,
    failed = 0,
    deleted = 0,
    storageReclaimed = 0,
  } = results;

  return (
    <div className="summary-screen">
      <h2>Cleanup Complete!</h2>

      <div className="summary-stats">
        {unsubscribed > 0 && (
          <div className="summary-item success">
            <span className="icon">✅</span>
            <span>{unsubscribed} subscriptions unsubscribed</span>
          </div>
        )}

        {manualRequired > 0 && (
          <div className="summary-item warning">
            <span className="icon">🔧</span>
            <span>{manualRequired} require manual action</span>
          </div>
        )}

        {failed > 0 && (
          <div className="summary-item error">
            <span className="icon">❌</span>
            <span>{failed} failed</span>
          </div>
        )}

        {deleted > 0 && (
          <div className="summary-item info">
            <span className="icon">🗑️</span>
            <span>{deleted.toLocaleString()} emails moved to trash</span>
          </div>
        )}

        {storageReclaimed > 0 && (
          <div className="summary-item info">
            <span className="icon">💾</span>
            <span>{formatBytes(storageReclaimed)} reclaimed</span>
          </div>
        )}
      </div>

      <div className="summary-actions">
        <a href={api.exportCsv()} className="btn btn-secondary" download>
          Download CSV
        </a>
        <button onClick={onDismiss} className="btn btn-primary">
          Done
        </button>
      </div>
    </div>
  );
}

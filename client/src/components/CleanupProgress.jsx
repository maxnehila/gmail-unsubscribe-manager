function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

export function CleanupProgress({ progress, onCancel }) {
  const isComplete = progress?.status === 'complete';
  const isCancelled = progress?.status === 'cancelled';
  const isError = progress?.status === 'error';
  const isRunning = progress?.status === 'running' || progress?.status === 'starting';

  const percentComplete = progress?.total > 0
    ? Math.round((progress.processed / progress.total) * 100)
    : 0;

  return (
    <div className="cleanup-progress">
      <div className="progress-content">
        <h2>
          {isComplete && 'Cleanup Complete!'}
          {isCancelled && 'Cleanup Cancelled'}
          {isError && 'Cleanup Error'}
          {isRunning && 'Cleaning Up...'}
          {!progress && 'Initializing...'}
        </h2>

        {progress?.message && (
          <p className="progress-message">{progress.message}</p>
        )}

        <div className="progress-bar-container">
          <div className="progress-bar">
            <div
              className={`progress-fill ${isComplete ? 'complete' : ''} ${isError ? 'error' : ''}`}
              style={{ width: `${percentComplete}%` }}
            />
          </div>
          <span className="progress-percent">{percentComplete}%</span>
        </div>

        <div className="progress-stats-grid">
          <div className="progress-stat">
            <div className="stat-value">{progress?.processed?.toLocaleString() || 0}</div>
            <div className="stat-label">Processed</div>
          </div>
          <div className="progress-stat">
            <div className="stat-value">{progress?.total?.toLocaleString() || 0}</div>
            <div className="stat-label">Total</div>
          </div>
          <div className="progress-stat">
            <div className="stat-value deleted">{progress?.deleted?.toLocaleString() || 0}</div>
            <div className="stat-label">Deleted</div>
          </div>
          <div className="progress-stat">
            <div className="stat-value reclaimed">{formatBytes(progress?.reclaimedStorage || 0)}</div>
            <div className="stat-label">Reclaimed</div>
          </div>
        </div>

        {isRunning && (
          <button onClick={onCancel} className="btn btn-secondary btn-large">
            Cancel
          </button>
        )}

        {(isComplete || isCancelled) && progress?.canUndo && (
          <p className="undo-hint">
            You can undo this action within 30 seconds
          </p>
        )}
      </div>
    </div>
  );
}

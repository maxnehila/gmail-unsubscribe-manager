export function ActionProgress({ action, current, total, message }) {
  const percentage = total > 0 ? Math.round((current / total) * 100) : 0;

  return (
    <div className="action-progress">
      <h3>{action === 'unsubscribe' ? 'Unsubscribing...' : 'Deleting emails...'}</h3>
      <p>{message}</p>

      <div className="progress-bar">
        <div className="progress-fill" style={{ width: `${percentage}%` }} />
      </div>

      <div className="progress-stats">
        <span>
          {current} / {total}
        </span>
      </div>
    </div>
  );
}

export function ScanProgress({ progress, onCancel }) {
  const { status, processed, total, message } = progress || {};

  const percentage = total > 0 ? Math.round((processed / total) * 100) : 0;

  return (
    <div className="scan-progress">
      <h3>Scanning Inbox</h3>
      <p>{message || 'Starting...'}</p>

      <div className="progress-bar">
        <div
          className="progress-fill"
          style={{ width: `${percentage}%` }}
        />
      </div>

      <div className="progress-stats">
        <span>{processed?.toLocaleString() || 0} processed</span>
        {total > 0 && <span>~{total.toLocaleString()} total</span>}
      </div>

      {status === 'scanning' && (
        <button onClick={onCancel} className="btn btn-secondary">
          Cancel Scan
        </button>
      )}
    </div>
  );
}

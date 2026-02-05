import { useScan } from '../context/ScanContext';

function formatNumber(num) {
  if (!num) return '0';
  return num.toLocaleString();
}

function getPhaseLabel(phase) {
  switch (phase) {
    case 'initializing':
      return 'Initializing...';
    case 'collecting':
      return 'Scanning emails...';
    case 'analyzing':
      return 'Analyzing engagement...';
    case 'inbox':
      return 'Getting inbox stats...';
    case 'done':
      return 'Complete!';
    default:
      return 'Processing...';
  }
}

function getStatusIcon(status) {
  switch (status) {
    case 'complete':
      return '✓';
    case 'in_progress':
    case 'analyzing':
      return '◌';
    case 'pending':
      return '○';
    case 'error':
      return '✗';
    default:
      return '○';
  }
}

function getStatusClass(status) {
  switch (status) {
    case 'complete':
      return 'status-complete';
    case 'in_progress':
    case 'analyzing':
      return 'status-active';
    case 'pending':
      return 'status-pending';
    case 'error':
      return 'status-error';
    default:
      return '';
  }
}

export function ScanProgressModal({ onClose }) {
  const { scanProgress, cancelScan, isScanning } = useScan();

  if (!scanProgress) return null;

  const { status, phase, processed, total, message, subscriptions, categories, senders, inbox } = scanProgress;
  const progressPercent = total > 0 ? Math.round((processed / total) * 100) : 0;

  const isComplete = status === 'complete';
  const isError = status === 'error';
  const isCancelled = status === 'cancelled';

  return (
    <div className="modal-overlay">
      <div className="modal scan-progress-modal">
        <div className="modal-header">
          <h2>
            {isComplete ? 'Scan Complete!' : isError ? 'Scan Error' : isCancelled ? 'Scan Cancelled' : 'Scanning Your Inbox'}
          </h2>
          {(isComplete || isError || isCancelled) && (
            <button className="modal-close" onClick={onClose}>×</button>
          )}
        </div>

        <div className="modal-content">
          {/* Main Progress */}
          <div className="scan-main-progress">
            <div className="progress-phase">{getPhaseLabel(phase)}</div>
            <div className="progress-bar-container">
              <div
                className={`progress-bar ${isComplete ? 'complete' : ''}`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="progress-stats">
              <span>{formatNumber(processed)} / {formatNumber(total)} emails</span>
              <span>{progressPercent}%</span>
            </div>
            <div className="progress-message">{message}</div>
          </div>

          {/* Sub-task Status */}
          <div className="scan-subtasks">
            <div className={`subtask ${getStatusClass(subscriptions?.status)}`}>
              <span className="subtask-icon">{getStatusIcon(subscriptions?.status)}</span>
              <span className="subtask-label">Subscriptions</span>
              {subscriptions?.count !== undefined && (
                <span className="subtask-count">{formatNumber(subscriptions.count)} found</span>
              )}
            </div>
            <div className={`subtask ${getStatusClass(categories?.status)}`}>
              <span className="subtask-icon">{getStatusIcon(categories?.status)}</span>
              <span className="subtask-label">Categories</span>
              {categories?.count !== undefined && (
                <span className="subtask-count">{formatNumber(categories.count)} types</span>
              )}
            </div>
            <div className={`subtask ${getStatusClass(senders?.status)}`}>
              <span className="subtask-icon">{getStatusIcon(senders?.status)}</span>
              <span className="subtask-label">Sender Analysis</span>
              {senders?.count !== undefined && (
                <span className="subtask-count">{formatNumber(senders.count)} senders</span>
              )}
            </div>
            <div className={`subtask ${getStatusClass(inbox?.status)}`}>
              <span className="subtask-icon">{getStatusIcon(inbox?.status)}</span>
              <span className="subtask-label">Inbox Stats</span>
            </div>
          </div>

          {/* Error Message */}
          {isError && (
            <div className="scan-error">
              <p>{message}</p>
            </div>
          )}
        </div>

        <div className="modal-footer">
          {isScanning && !isComplete && !isError && !isCancelled && (
            <button className="btn btn-secondary" onClick={cancelScan}>
              Cancel Scan
            </button>
          )}
          {(isComplete || isError || isCancelled) && (
            <button className="btn btn-primary" onClick={onClose}>
              {isComplete ? 'View Results' : 'Close'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default ScanProgressModal;

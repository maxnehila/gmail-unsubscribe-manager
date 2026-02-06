import { useState, useEffect, useRef } from 'react';
import { persistence } from '../../services/persistence';

function formatTimeAgo(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const seconds = Math.floor((Date.now() - date) / 1000);

  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

function getActionIcon(type) {
  switch (type) {
    case 'delete': return '🗑️';
    case 'unsubscribe': return '📭';
    case 'keep': return '✓';
    case 'archive': return '📥';
    case 'block': return '🚫';
    default: return '📧';
  }
}

function getActionColor(type) {
  switch (type) {
    case 'delete': return '#ef4444';
    case 'unsubscribe': return '#f97316';
    case 'keep': return '#22c55e';
    case 'archive': return '#3b82f6';
    case 'block': return '#6b7280';
    default: return '#8b5cf6';
  }
}

export function ActivityPanel({ isOpen, onClose, pinned, onPinToggle }) {
  const [activities, setActivities] = useState([]);
  const panelRef = useRef(null);

  // Load activities
  useEffect(() => {
    const loadActivities = () => {
      const history = persistence.loadCleanupHistory();
      setActivities(history);
    };

    loadActivities();

    // Refresh periodically when open
    if (isOpen) {
      const interval = setInterval(loadActivities, 5000);
      return () => clearInterval(interval);
    }
  }, [isOpen]);

  // Handle click outside to close (unless pinned)
  useEffect(() => {
    if (!isOpen || pinned) return;

    const handleClickOutside = (event) => {
      if (panelRef.current && !panelRef.current.contains(event.target)) {
        // Check if click was on the history toggle button
        if (event.target.closest('.history-toggle')) return;
        onClose();
      }
    };

    // Delay adding listener to avoid immediate close
    const timeout = setTimeout(() => {
      document.addEventListener('mousedown', handleClickOutside);
    }, 100);

    return () => {
      clearTimeout(timeout);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, pinned, onClose]);

  const handleUndo = (activityId) => {
    // TODO: Implement undo functionality
    console.log('Undo activity:', activityId);
  };

  return (
    <div
      ref={panelRef}
      className={`activity-panel ${isOpen ? 'open' : ''} ${pinned ? 'pinned' : ''}`}
    >
      <div className="activity-panel-header">
        <h3>Activity History</h3>
        <div className="activity-panel-actions">
          <button
            className={`pin-button ${pinned ? 'active' : ''}`}
            onClick={onPinToggle}
            title={pinned ? 'Unpin panel' : 'Pin panel open'}
          >
            📌
          </button>
          <button
            className="close-button"
            onClick={onClose}
            title="Close panel"
          >
            ×
          </button>
        </div>
      </div>

      <div className="activity-panel-content">
        {activities.length === 0 ? (
          <div className="activity-empty">
            <p>No cleanup activity yet</p>
            <p className="muted">Your cleanup actions will appear here</p>
          </div>
        ) : (
          <ul className="activity-list">
            {activities.map((activity) => (
              <li key={activity.id} className="activity-item">
                <div
                  className="activity-icon"
                  style={{ backgroundColor: getActionColor(activity.type) }}
                >
                  {getActionIcon(activity.type)}
                </div>
                <div className="activity-details">
                  <div className="activity-description">
                    {activity.description}
                  </div>
                  <div className="activity-meta">
                    <span className="activity-time">
                      {formatTimeAgo(activity.timestamp)}
                    </span>
                    {activity.emailsDeleted && (
                      <span className="activity-stat">
                        {activity.emailsDeleted} emails
                      </span>
                    )}
                    {activity.storageReclaimed > 0 && (
                      <span className="activity-stat">
                        {formatBytes(activity.storageReclaimed)}
                      </span>
                    )}
                  </div>
                </div>
                {activity.canUndo && (
                  <button
                    className="activity-undo"
                    onClick={() => handleUndo(activity.id)}
                  >
                    Undo
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

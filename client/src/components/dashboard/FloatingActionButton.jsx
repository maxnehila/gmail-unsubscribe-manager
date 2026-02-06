import { useState } from 'react';

export function FloatingActionButton({
  selectedCount,
  onKeep,
  onDelete,
  onUnsubscribe,
  onDeleteAndUnsubscribe,
  hasSubscriptions = false
}) {
  const [expanded, setExpanded] = useState(false);

  if (selectedCount === 0) {
    return null;
  }

  const handleAction = (action) => {
    setExpanded(false);
    action();
  };

  return (
    <div
      className={`fab-cluster ${expanded ? 'expanded' : ''}`}
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
    >
      {expanded && (
        <div className="fab-actions">
          <button
            className="fab-action fab-keep"
            onClick={() => handleAction(onKeep)}
            title="Keep selected"
          >
            <span className="fab-action-icon">✓</span>
            <span className="fab-action-label">Keep</span>
          </button>

          <button
            className="fab-action fab-delete"
            onClick={() => handleAction(onDelete)}
            title="Delete selected"
          >
            <span className="fab-action-icon">🗑️</span>
            <span className="fab-action-label">Delete</span>
          </button>

          {hasSubscriptions && (
            <>
              <button
                className="fab-action fab-unsubscribe"
                onClick={() => handleAction(onUnsubscribe)}
                title="Unsubscribe from selected"
              >
                <span className="fab-action-icon">📭</span>
                <span className="fab-action-label">Unsubscribe</span>
              </button>

              <button
                className="fab-action fab-delete-unsub"
                onClick={() => handleAction(onDeleteAndUnsubscribe)}
                title="Delete and unsubscribe"
              >
                <span className="fab-action-icon">🗑️📭</span>
                <span className="fab-action-label">Delete & Unsub</span>
              </button>
            </>
          )}
        </div>
      )}

      <button
        className="fab-main"
        onClick={() => setExpanded(!expanded)}
        aria-label={`${selectedCount} items selected. Click to show actions.`}
      >
        <span className="fab-count">{selectedCount}</span>
        <span className="fab-icon">{expanded ? '×' : '⋮'}</span>
      </button>
    </div>
  );
}

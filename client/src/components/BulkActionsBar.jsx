export function BulkActionsBar({
  selectedCount,
  totalEmails,
  onKeep,
  onShowConfirmation,
  hasProtected,
}) {
  if (selectedCount === 0) return null;

  return (
    <div className="bulk-actions-bar">
      <div className="selection-info">
        <strong>{selectedCount}</strong> senders selected
        {totalEmails > 0 && <span> ({totalEmails.toLocaleString()} emails)</span>}
        {hasProtected && <span className="protected-warning"> Includes protected</span>}
      </div>
      <div className="bulk-actions">
        <button onClick={onKeep} className="btn btn-success">
          Keep Selected
        </button>
        <button onClick={() => onShowConfirmation('unsubscribe')} className="btn btn-warning">
          Unsubscribe Selected
        </button>
        <button onClick={() => onShowConfirmation('delete')} className="btn btn-danger">
          Unsubscribe + Delete
        </button>
      </div>
    </div>
  );
}

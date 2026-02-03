import { useState } from 'react';

export function ConfirmationModal({
  action,
  selectedSenders,
  totalEmails,
  protectedSenders,
  onConfirm,
  onCancel,
}) {
  const [protectedConfirmed, setProtectedConfirmed] = useState(false);

  const hasProtected = protectedSenders.length > 0;
  const canConfirm = !hasProtected || protectedConfirmed;

  return (
    <div className="modal-overlay">
      <div className="modal">
        <h2>
          {action === 'unsubscribe' ? 'Confirm Unsubscribe' : 'Confirm Unsubscribe & Delete'}
        </h2>

        <div className="modal-content">
          <p>
            <strong>{selectedSenders.length}</strong> senders will be unsubscribed
          </p>
          {action === 'delete' && (
            <p>
              <strong>{totalEmails.toLocaleString()}</strong> emails will be moved to trash
            </p>
          )}

          {hasProtected && (
            <div className="protected-warning-box">
              <h4>⚠️ Warning: Protected Senders</h4>
              <p>The following senders may be important (banks, payments, etc.):</p>
              <ul>
                {protectedSenders.map((s) => (
                  <li key={s.id}>
                    {s.senderName} ({s.senderEmail})
                  </li>
                ))}
              </ul>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={protectedConfirmed}
                  onChange={(e) => setProtectedConfirmed(e.target.checked)}
                />
                I understand and want to proceed with protected senders
              </label>
            </div>
          )}
        </div>

        <div className="modal-actions">
          <button onClick={onCancel} className="btn btn-secondary">
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className={`btn ${action === 'delete' ? 'btn-danger' : 'btn-warning'}`}
            disabled={!canConfirm}
          >
            {action === 'unsubscribe' ? 'Unsubscribe' : 'Unsubscribe & Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}

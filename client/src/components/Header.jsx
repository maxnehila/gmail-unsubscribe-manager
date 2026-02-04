import { api } from '../services/api';

export function Header({ email, onDisconnect }) {
  const handleExport = () => {
    // Trigger download of CSV export
    window.location.href = api.exportFullCsv();
  };

  return (
    <header className="header">
      <h1>Gmail Unsubscribe Manager</h1>
      {email && (
        <div className="header-actions">
          <button onClick={handleExport} className="export-btn" title="Export all data as CSV">
            <span>📥</span>
            <span>Export CSV</span>
          </button>
          <div className="user-info">
            <span>{email}</span>
            <button onClick={onDisconnect} className="btn btn-secondary">
              Disconnect
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

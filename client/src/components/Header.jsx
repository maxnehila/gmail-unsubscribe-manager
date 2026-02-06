import { api } from '../services/api';

export function Header({ email, onDisconnect }) {
  const handleExport = () => {
    window.location.href = api.exportFullCsv();
  };

  return (
    <header className="header">
      <h1>Gmail Manager</h1>
      {email && (
        <div className="header-actions">
          <button onClick={handleExport} className="export-btn" title="Export all data as CSV">
            <span>📥</span>
            <span className="export-label">Export</span>
          </button>
          <div className="user-info">
            <span className="user-email">{email}</span>
            <button onClick={onDisconnect} className="btn btn-secondary btn-small">
              Disconnect
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

export default Header;

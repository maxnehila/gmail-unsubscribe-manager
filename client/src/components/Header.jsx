import { useState } from 'react';
import { api } from '../services/api';
import { useScan } from '../context/ScanContext';
import { ScanProgressModal } from './ScanProgressModal';

export function Header({ email, onDisconnect }) {
  const {
    isScanning,
    hasScanData,
    startScan,
    getTimeSinceLastScan
  } = useScan();

  const [showScanModal, setShowScanModal] = useState(false);
  const [showTimeRangeDropdown, setShowTimeRangeDropdown] = useState(false);

  const handleExport = () => {
    window.location.href = api.exportFullCsv();
  };

  const handleRescan = async (timeRange = 'all') => {
    setShowTimeRangeDropdown(false);
    setShowScanModal(true);
    await startScan(timeRange);
  };

  const handleScanModalClose = () => {
    setShowScanModal(false);
  };

  const timeSinceLastScan = getTimeSinceLastScan();

  return (
    <header className="header">
      <h1>Gmail Unsubscribe Manager</h1>
      {email && (
        <div className="header-actions">
          {/* Scan Status Indicator */}
          <div className="scan-status-indicator">
            {isScanning ? (
              <div className="scan-status scanning">
                <span className="scan-spinner"></span>
                <span className="scan-text">Scanning...</span>
              </div>
            ) : hasScanData ? (
              <div className="scan-status has-data">
                <span className="scan-icon">✓</span>
                <span className="scan-text">
                  Last scan: {timeSinceLastScan || 'Unknown'}
                </span>
                <div className="rescan-dropdown-container">
                  <button
                    className="btn btn-small rescan-btn"
                    onClick={() => setShowTimeRangeDropdown(!showTimeRangeDropdown)}
                  >
                    Rescan ▾
                  </button>
                  {showTimeRangeDropdown && (
                    <div className="rescan-dropdown">
                      <button onClick={() => handleRescan('30days')}>Last 30 days</button>
                      <button onClick={() => handleRescan('6months')}>Last 6 months</button>
                      <button onClick={() => handleRescan('1year')}>Last year</button>
                      <button onClick={() => handleRescan('all')}>All time</button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="scan-status no-data">
                <span className="scan-icon">○</span>
                <span className="scan-text">No scan data</span>
              </div>
            )}
          </div>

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

      {showScanModal && <ScanProgressModal onClose={handleScanModalClose} />}
    </header>
  );
}

export default Header;

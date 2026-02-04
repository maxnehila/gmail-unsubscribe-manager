import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { SenderInsights } from './SenderInsights';

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  return new Date(dateStr).toLocaleDateString();
}

function formatPercent(value) {
  return `${Math.round(value * 100)}%`;
}

function EngagementBadge({ score }) {
  const colors = {
    high: { bg: '#dcfce7', text: '#166534' },
    medium: { bg: '#fef3c7', text: '#92400e' },
    low: { bg: '#fee2e2', text: '#991b1b' }
  };
  const style = colors[score] || colors.low;

  return (
    <span
      className="engagement-badge"
      style={{ backgroundColor: style.bg, color: style.text }}
    >
      {score}
    </span>
  );
}

function SenderDetailRow({ sender, onAction, actionInProgress, onNavigate }) {
  const [olderThanDays, setOlderThanDays] = useState(30);

  return (
    <tr className="sender-detail-row">
      <td colSpan={8}>
        <div className="sender-detail-content">
          <div className="sender-detail-stats">
            <div className="stat-item">
              <span className="stat-label">First email:</span>
              <span className="stat-value">{formatDate(sender.firstEmailDate)}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Total replies:</span>
              <span className="stat-value">{sender.replyCount}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Engagement:</span>
              <EngagementBadge score={sender.engagementScore} />
            </div>
            {sender.isSubscription && (
              <div className="stat-item">
                <span className="subscription-badge">📬 Subscription</span>
                {onNavigate && (
                  <button
                    className="cross-nav-link"
                    onClick={() => onNavigate('subscriptions', { search: sender.email })}
                  >
                    📬 Unsubscribe
                  </button>
                )}
              </div>
            )}
          </div>

          {sender.recentEmails && sender.recentEmails.length > 0 && (
            <div className="recent-emails">
              <h5>Recent emails:</h5>
              <ul>
                {sender.recentEmails.map((email) => (
                  <li key={email.id} className={email.isUnread ? 'unread' : ''}>
                    <span className="email-date">{formatDate(email.date)}</span>
                    <span className="email-subject">{email.subject || '(no subject)'}</span>
                    {email.isUnread && <span className="unread-dot">●</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="sender-actions">
            <button
              onClick={() => onAction('keep', sender.email)}
              className="btn btn-small btn-secondary"
              disabled={actionInProgress}
            >
              Keep All
            </button>
            <button
              onClick={() => onAction('deleteAll', sender.email)}
              className="btn btn-small btn-danger"
              disabled={actionInProgress}
            >
              Delete All
            </button>
            <div className="action-with-input">
              <button
                onClick={() => onAction('deleteOlder', sender.email, { olderThanDays })}
                className="btn btn-small btn-danger"
                disabled={actionInProgress}
              >
                Delete Older Than
              </button>
              <select
                value={olderThanDays}
                onChange={(e) => setOlderThanDays(Number(e.target.value))}
              >
                <option value={30}>30 days</option>
                <option value={90}>90 days</option>
                <option value={180}>6 months</option>
                <option value={365}>1 year</option>
              </select>
            </div>
            <button
              onClick={() => onAction('deleteUnread', sender.email)}
              className="btn btn-small btn-danger"
              disabled={actionInProgress}
            >
              Delete Unread
            </button>
            <button
              onClick={() => onAction('block', sender.email)}
              className="btn btn-small btn-danger"
              disabled={actionInProgress}
            >
              🚫 Block Sender
            </button>
          </div>
        </div>
      </td>
    </tr>
  );
}

export function SenderAuditTab({ onNavigate }) {
  const [senders, setSenders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(null);
  const [filter, setFilter] = useState('all');
  const [sortField, setSortField] = useState('totalEmails');
  const [sortOrder, setSortOrder] = useState('desc');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(new Set());
  const [expandedSender, setExpandedSender] = useState(null);
  const [showConfirmModal, setShowConfirmModal] = useState(null);
  const [actionInProgress, setActionInProgress] = useState(false);
  const [timeRange, setTimeRange] = useState('all');
  const [error, setError] = useState(null);

  const loadSenders = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getSenders({ filter, sort: sortField, order: sortOrder, search });
      setSenders(data.senders || []);
    } catch (err) {
      console.error('Failed to load senders:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filter, sortField, sortOrder, search]);

  useEffect(() => {
    loadSenders();
  }, [loadSenders]);

  const startScan = async () => {
    setIsScanning(true);
    setError(null);
    setScanProgress({ status: 'starting', message: 'Initializing...' });

    try {
      await api.startSenderScan(timeRange);

      const pollProgress = async () => {
        try {
          const progress = await api.getSenderScanProgress();
          setScanProgress(progress);

          if (progress.status === 'complete') {
            setIsScanning(false);
            await loadSenders();
          } else if (progress.status === 'error') {
            setIsScanning(false);
            setError(progress.message);
          } else if (progress.status === 'cancelled') {
            setIsScanning(false);
          } else {
            setTimeout(pollProgress, 1000);
          }
        } catch (err) {
          console.error('Progress poll error:', err);
          setIsScanning(false);
          setError('Lost connection to server');
        }
      };

      pollProgress();
    } catch (err) {
      console.error('Scan start failed:', err);
      setIsScanning(false);
      setError(err.message);
    }
  };

  const handleSort = (field) => {
    if (sortField === field) {
      setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  };

  const toggleSelect = (email) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(email)) {
        next.delete(email);
      } else {
        next.add(email);
      }
      return next;
    });
  };

  const selectAll = () => {
    setSelected(new Set(senders.map((s) => s.email)));
  };

  const selectNone = () => {
    setSelected(new Set());
  };

  const handleSenderAction = async (action, email, options = {}) => {
    if (action === 'keep') {
      // Mark as keep - no confirmation needed
      return;
    }

    const sender = senders.find((s) => s.email === email);
    if (!sender) return;

    setShowConfirmModal({
      action,
      emails: [email],
      count: 1,
      totalEmails: sender.totalEmails,
      totalSize: sender.totalSize,
      options
    });
  };

  const handleBulkAction = (action) => {
    if (selected.size === 0) return;

    const selectedSenders = senders.filter((s) => selected.has(s.email));
    const totalEmails = selectedSenders.reduce((sum, s) => sum + s.totalEmails, 0);
    const totalSize = selectedSenders.reduce((sum, s) => sum + s.totalSize, 0);

    setShowConfirmModal({
      action,
      emails: Array.from(selected),
      count: selected.size,
      totalEmails,
      totalSize,
      options: {}
    });
  };

  const executeAction = async () => {
    const { action, emails, options } = showConfirmModal;
    setActionInProgress(true);

    try {
      if (action === 'block') {
        await api.blockSenders(emails);
      } else {
        await api.deleteSenderEmails(emails, options);
      }

      setShowConfirmModal(null);
      setSelected(new Set());
      setExpandedSender(null);
      await loadSenders();
    } catch (err) {
      console.error('Action failed:', err);
      alert(`Action failed: ${err.message}`);
    } finally {
      setActionInProgress(false);
    }
  };

  const handleFilterClick = (newFilter) => {
    setFilter(newFilter);
  };

  // Scanning view
  if (isScanning) {
    return (
      <div className="sender-audit scanning">
        <h3>Analyzing Senders</h3>
        <p>{scanProgress?.message || 'Starting...'}</p>
        <div className="progress-bar">
          <div
            className="progress-fill"
            style={{
              width: scanProgress?.total
                ? `${(scanProgress.processed / scanProgress.total) * 100}%`
                : '0%'
            }}
          />
        </div>
        <div className="progress-stats">
          <span>{scanProgress?.processed?.toLocaleString() || 0} processed</span>
          {scanProgress?.total > 0 && (
            <span>~{scanProgress.total.toLocaleString()} total</span>
          )}
        </div>
        <button
          onClick={() => api.cancelSenderScan()}
          className="btn btn-secondary"
        >
          Cancel
        </button>
      </div>
    );
  }

  // Empty state
  if (!loading && senders.length === 0 && filter === 'all') {
    return (
      <div className="sender-audit empty">
        <h3>Sender Audit</h3>
        <p>Analyze all senders in your inbox with engagement metrics.</p>
        {error && <p className="error-message">{error}</p>}
        <div className="time-range-select">
          <label>Time range:</label>
          <select value={timeRange} onChange={(e) => setTimeRange(e.target.value)}>
            <option value="30days">Last 30 days</option>
            <option value="6months">Last 6 months</option>
            <option value="1year">Last year</option>
            <option value="all">All time</option>
          </select>
        </div>
        <button onClick={startScan} className="btn btn-primary btn-large">
          Start Sender Audit
        </button>
      </div>
    );
  }

  const filterOptions = [
    { value: 'all', label: 'All Senders' },
    { value: 'nonSubscription', label: 'Non-Subscription Only' },
    { value: 'neverReplied', label: 'Never Replied (0%)' },
    { value: 'lowEngagement', label: 'Low Engagement' },
    { value: 'inactive', label: 'Inactive (6+ months)' },
    { value: 'highVolume', label: 'High Volume (50+)' }
  ];

  return (
    <div className="sender-audit">
      <SenderInsights onFilterClick={handleFilterClick} />

      <div className="sender-audit-header">
        <h3>Sender Audit</h3>
        <div className="header-controls">
          <input
            type="text"
            placeholder="Search senders..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="search-input"
          />
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            {filterOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <button onClick={startScan} className="btn btn-secondary">
            Rescan
          </button>
        </div>
      </div>

      {/* Bulk Actions */}
      <div className="bulk-actions-bar">
        <div className="selection-controls">
          <button onClick={selectAll} className="btn btn-small">Select All</button>
          <button onClick={selectNone} className="btn btn-small">Select None</button>
          {selected.size > 0 && (
            <span className="selection-count">{selected.size} selected</span>
          )}
        </div>
        {selected.size > 0 && (
          <div className="bulk-actions">
            <button
              onClick={() => handleBulkAction('deleteAll')}
              className="btn btn-small btn-danger"
            >
              Delete All From Selected
            </button>
            <button
              onClick={() => handleBulkAction('block')}
              className="btn btn-small btn-danger"
            >
              Block Selected
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="loading">Loading senders...</div>
      ) : (
        <div className="table-wrapper">
          <table className="sender-table">
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    checked={selected.size === senders.length && senders.length > 0}
                    onChange={(e) => (e.target.checked ? selectAll() : selectNone())}
                  />
                </th>
                <th onClick={() => handleSort('name')} className="sortable">
                  Sender
                  {sortField === 'name' && (sortOrder === 'asc' ? ' ▲' : ' ▼')}
                </th>
                <th onClick={() => handleSort('totalEmails')} className="sortable">
                  Emails
                  {sortField === 'totalEmails' && (sortOrder === 'asc' ? ' ▲' : ' ▼')}
                </th>
                <th onClick={() => handleSort('lastEmailDate')} className="sortable">
                  Last Email
                  {sortField === 'lastEmailDate' && (sortOrder === 'asc' ? ' ▲' : ' ▼')}
                </th>
                <th onClick={() => handleSort('replyRate')} className="sortable">
                  Reply %
                  {sortField === 'replyRate' && (sortOrder === 'asc' ? ' ▲' : ' ▼')}
                </th>
                <th onClick={() => handleSort('readRate')} className="sortable">
                  Read %
                  {sortField === 'readRate' && (sortOrder === 'asc' ? ' ▲' : ' ▼')}
                </th>
                <th onClick={() => handleSort('totalSize')} className="sortable">
                  Size
                  {sortField === 'totalSize' && (sortOrder === 'asc' ? ' ▲' : ' ▼')}
                </th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {senders.map((sender) => (
                <>
                  <tr
                    key={sender.email}
                    className={`
                      ${selected.has(sender.email) ? 'selected' : ''}
                      ${sender.isInactive ? 'inactive' : ''}
                      ${sender.isLowEngagement ? 'low-engagement' : ''}
                    `}
                  >
                    <td>
                      <input
                        type="checkbox"
                        checked={selected.has(sender.email)}
                        onChange={() => toggleSelect(sender.email)}
                      />
                    </td>
                    <td className="sender-cell">
                      <div className="sender-name">{sender.name}</div>
                      <div className="sender-email">{sender.email}</div>
                    </td>
                    <td>{sender.totalEmails.toLocaleString()}</td>
                    <td>{formatDate(sender.lastEmailDate)}</td>
                    <td>
                      <span className={sender.replyRate === 0 ? 'zero-rate' : ''}>
                        {formatPercent(sender.replyRate)}
                      </span>
                    </td>
                    <td>
                      <span className={sender.readRate < 0.1 ? 'low-rate' : ''}>
                        {formatPercent(sender.readRate)}
                      </span>
                    </td>
                    <td>{formatBytes(sender.totalSize)}</td>
                    <td>
                      <button
                        onClick={() => setExpandedSender(
                          expandedSender === sender.email ? null : sender.email
                        )}
                        className="btn btn-small btn-icon"
                      >
                        {expandedSender === sender.email ? '▼' : '▶'}
                      </button>
                    </td>
                  </tr>
                  {expandedSender === sender.email && (
                    <SenderDetailRow
                      sender={sender}
                      onAction={handleSenderAction}
                      actionInProgress={actionInProgress}
                      onNavigate={onNavigate}
                    />
                  )}
                </>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {senders.length === 0 && !loading && filter !== 'all' && (
        <div className="no-results">No senders match the selected filter</div>
      )}

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="modal-overlay">
          <div className="modal">
            <h2>
              {showConfirmModal.action === 'block' ? 'Block Senders' : 'Delete Emails'}
            </h2>
            <div className="modal-content">
              {showConfirmModal.action === 'block' ? (
                <p>
                  <strong>{showConfirmModal.count}</strong> sender(s) will be blocked.
                  Future emails from them will go to spam.
                </p>
              ) : (
                <>
                  <p>
                    <strong>{showConfirmModal.totalEmails.toLocaleString()}</strong> emails
                    from <strong>{showConfirmModal.count}</strong> sender(s) will be moved to trash.
                  </p>
                  <p>Total size: {formatBytes(showConfirmModal.totalSize)}</p>
                </>
              )}
            </div>
            <div className="modal-actions">
              <button
                onClick={() => setShowConfirmModal(null)}
                className="btn btn-secondary"
                disabled={actionInProgress}
              >
                Cancel
              </button>
              <button
                onClick={executeAction}
                className="btn btn-danger"
                disabled={actionInProgress}
              >
                {actionInProgress ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

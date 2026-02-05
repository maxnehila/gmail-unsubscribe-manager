import { useState, useMemo } from 'react';
import { useScan } from '../context/ScanContext';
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
  const { hasScanData, getSenders, recordCleanup } = useScan();

  const [filter, setFilter] = useState('all');
  const [sortField, setSortField] = useState('totalEmails');
  const [sortOrder, setSortOrder] = useState('desc');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(new Set());
  const [expandedSender, setExpandedSender] = useState(null);
  const [showConfirmModal, setShowConfirmModal] = useState(null);
  const [actionInProgress, setActionInProgress] = useState(false);

  // Get senders from scan data
  const allSenders = getSenders();

  // Filter and sort senders
  const senders = useMemo(() => {
    let filtered = [...allSenders];

    // Apply filter
    switch (filter) {
      case 'nonSubscription':
        filtered = filtered.filter(s => !s.isSubscription);
        break;
      case 'neverReplied':
        filtered = filtered.filter(s => s.replyRate === 0);
        break;
      case 'lowEngagement':
        filtered = filtered.filter(s => s.isLowEngagement);
        break;
      case 'inactive':
        filtered = filtered.filter(s => s.isInactive);
        break;
      case 'highVolume':
        filtered = filtered.filter(s => s.totalEmails >= 50);
        break;
      default:
        break;
    }

    // Apply search
    if (search) {
      const searchLower = search.toLowerCase();
      filtered = filtered.filter(s =>
        s.email.toLowerCase().includes(searchLower) ||
        s.name.toLowerCase().includes(searchLower)
      );
    }

    // Apply sort
    filtered.sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];

      if (sortField === 'name' || sortField === 'email') {
        aVal = aVal?.toLowerCase() || '';
        bVal = bVal?.toLowerCase() || '';
      }

      if (sortOrder === 'asc') {
        return aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
      } else {
        return aVal > bVal ? -1 : aVal < bVal ? 1 : 0;
      }
    });

    return filtered;
  }, [allSenders, filter, sortField, sortOrder, search]);

  // Compute insights from scan data
  const insights = useMemo(() => {
    if (!allSenders.length) return null;

    const neverReplied = allSenders.filter(s => s.replyCount === 0);
    const neverRead = allSenders.filter(s => s.readRate === 0);
    const inactive = allSenders.filter(s => s.isInactive);
    const lowEngagement = allSenders.filter(s => s.isLowEngagement);
    const highVolume = allSenders.filter(s => s.totalEmails > 50);

    return {
      neverReplied: {
        count: neverReplied.length,
        emailCount: neverReplied.reduce((sum, s) => sum + s.totalEmails, 0),
        sizeBytes: neverReplied.reduce((sum, s) => sum + s.totalSize, 0)
      },
      neverRead: {
        count: neverRead.length,
        emailCount: neverRead.reduce((sum, s) => sum + s.totalEmails, 0),
        sizeBytes: neverRead.reduce((sum, s) => sum + s.totalSize, 0)
      },
      inactive: {
        count: inactive.length,
        emailCount: inactive.reduce((sum, s) => sum + s.totalEmails, 0),
        sizeBytes: inactive.reduce((sum, s) => sum + s.totalSize, 0)
      },
      lowEngagement: {
        count: lowEngagement.length,
        emailCount: lowEngagement.reduce((sum, s) => sum + s.totalEmails, 0),
        sizeBytes: lowEngagement.reduce((sum, s) => sum + s.totalSize, 0)
      },
      highVolume: {
        count: highVolume.length,
        emailCount: highVolume.reduce((sum, s) => sum + s.totalEmails, 0),
        sizeBytes: highVolume.reduce((sum, s) => sum + s.totalSize, 0)
      },
      total: {
        senderCount: allSenders.length,
        emailCount: allSenders.reduce((sum, s) => sum + s.totalEmails, 0),
        sizeBytes: allSenders.reduce((sum, s) => sum + s.totalSize, 0)
      }
    };
  }, [allSenders]);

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
    const { action, emails, totalEmails, totalSize, options } = showConfirmModal;
    setActionInProgress(true);

    try {
      if (action === 'block') {
        await api.blockSenders(emails);
        recordCleanup({
          type: 'block',
          description: `Blocked ${emails.length} sender(s)`,
          sendersBlocked: emails.length
        });
      } else {
        await api.deleteSenderEmails(emails, options);
        recordCleanup({
          type: 'delete',
          description: `Deleted emails from ${emails.length} sender(s)`,
          emailsDeleted: totalEmails,
          storageReclaimed: totalSize
        });
      }

      setShowConfirmModal(null);
      setSelected(new Set());
      setExpandedSender(null);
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

  // No scan data - show prompt
  if (!hasScanData || allSenders.length === 0) {
    return (
      <div className="sender-audit empty">
        <h3>Sender Audit</h3>
        <p>Run a scan from the Dashboard to analyze your senders.</p>
        <button
          onClick={() => onNavigate('dashboard')}
          className="btn btn-primary"
        >
          Go to Dashboard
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
      {insights && <SenderInsights insights={insights} onFilterClick={handleFilterClick} />}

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

      {senders.length === 0 && filter !== 'all' && (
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

export default SenderAuditTab;

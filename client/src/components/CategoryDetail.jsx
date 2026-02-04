import { useState, useEffect, useMemo, useCallback } from 'react';
import { api } from '../services/api';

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

export function CategoryDetail({ category, onBack, onAction, onNavigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(new Set());
  const [sortField, setSortField] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [showConfirmModal, setShowConfirmModal] = useState(null);
  const [actionInProgress, setActionInProgress] = useState(false);
  const [timeFilter, setTimeFilter] = useState('all');
  const [unreadOnly, setUnreadOnly] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.getCategoryEmails(category, {
        sort: sortField,
        order: sortOrder,
      });
      setData(result);
    } catch (err) {
      console.error('Failed to load category:', err);
    } finally {
      setLoading(false);
    }
  }, [category, sortField, sortOrder]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredEmails = useMemo(() => {
    if (!data?.emails) return [];
    let emails = data.emails;

    // Filter by time
    if (timeFilter !== 'all') {
      const days = timeFilter === '30days' ? 30 : timeFilter === '6months' ? 180 : 365;
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      emails = emails.filter((e) => new Date(e.date) >= cutoff);
    }

    // Filter by unread
    if (unreadOnly) {
      emails = emails.filter((e) => e.isUnread);
    }

    return emails;
  }, [data, timeFilter, unreadOnly]);

  const selectedEmails = useMemo(() => {
    return filteredEmails.filter((e) => selected.has(e.id));
  }, [filteredEmails, selected]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  };

  const toggleSelect = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectAll = () => {
    setSelected(new Set(filteredEmails.map((e) => e.id)));
  };

  const selectNone = () => {
    setSelected(new Set());
  };

  const getOlderThanDays = () => {
    if (timeFilter === '30days') return 30;
    if (timeFilter === '6months') return 180;
    if (timeFilter === '1year') return 365;
    return null;
  };

  const handleBulkAction = (action, scope) => {
    const isProtectedCategory = data?.displayInfo?.protected;
    const protectedEmails = scope === 'selected'
      ? selectedEmails.filter((e) => e.isProtected)
      : filteredEmails.filter((e) => e.isProtected);

    setShowConfirmModal({
      action,
      scope,
      count: scope === 'selected' ? selectedEmails.length : filteredEmails.length,
      size: scope === 'selected'
        ? selectedEmails.reduce((sum, e) => sum + e.sizeEstimate, 0)
        : filteredEmails.reduce((sum, e) => sum + e.sizeEstimate, 0),
      isProtectedCategory,
      protectedCount: protectedEmails.length,
      warningMessage: data?.displayInfo?.warningMessage,
    });
  };

  const executeAction = async () => {
    const { action, scope } = showConfirmModal;
    setActionInProgress(true);

    try {
      const options = {
        confirmProtected: true,
      };

      if (scope === 'selected') {
        options.messageIds = Array.from(selected);
      } else {
        if (unreadOnly) options.unreadOnly = true;
        const days = getOlderThanDays();
        if (days) options.olderThanDays = days;
      }

      if (action === 'archive') {
        await api.archiveCategory(category, options);
      } else {
        await api.deleteCategory(category, options);
      }

      setShowConfirmModal(null);
      setSelected(new Set());
      await loadData();
      onAction();
    } catch (err) {
      console.error('Action failed:', err);
      alert(`Action failed: ${err.message}`);
    } finally {
      setActionInProgress(false);
    }
  };

  if (loading) {
    return (
      <div className="category-detail loading">
        <p>Loading...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="category-detail error">
        <p>Failed to load category data</p>
        <button onClick={onBack} className="btn btn-secondary">
          Back
        </button>
      </div>
    );
  }

  const { displayInfo } = data;

  return (
    <div className="category-detail">
      <div className="category-detail-header">
        <button onClick={onBack} className="btn btn-secondary back-btn">
          ← Back
        </button>
        <div
          className="category-title"
          style={{ borderLeftColor: displayInfo.color }}
        >
          <span className="category-icon">{displayInfo.icon}</span>
          <div>
            <h2>{displayInfo.name}</h2>
            <p>{displayInfo.description}</p>
          </div>
        </div>
        <div className="category-summary">
          <span>{data.total.toLocaleString()} emails</span>
          <span>{formatBytes(data.totalSize)}</span>
          <span>{data.unreadCount} unread</span>
        </div>
      </div>

      {/* Filters */}
      <div className="category-filters">
        <div className="filter-group">
          <label>Time range:</label>
          <select value={timeFilter} onChange={(e) => setTimeFilter(e.target.value)}>
            <option value="all">All Time</option>
            <option value="30days">Last 30 days</option>
            <option value="6months">Last 6 months</option>
            <option value="1year">Last year</option>
          </select>
        </div>
        <label className="checkbox-filter">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => setUnreadOnly(e.target.checked)}
          />
          Unread only
        </label>
        <span className="filter-result">
          Showing {filteredEmails.length} emails
        </span>
      </div>

      {/* Bulk Actions */}
      <div className="category-actions">
        <div className="selection-controls">
          <button onClick={selectAll} className="btn btn-small">
            Select All
          </button>
          <button onClick={selectNone} className="btn btn-small">
            Select None
          </button>
          {selected.size > 0 && (
            <span className="selection-count">{selected.size} selected</span>
          )}
        </div>
        <div className="bulk-actions">
          {selected.size > 0 ? (
            <>
              <button
                onClick={() => handleBulkAction('archive', 'selected')}
                className="btn btn-small"
              >
                Archive Selected
              </button>
              <button
                onClick={() => handleBulkAction('delete', 'selected')}
                className="btn btn-small btn-danger"
              >
                Delete Selected
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => handleBulkAction('archive', 'filtered')}
                className="btn btn-small"
                disabled={filteredEmails.length === 0}
              >
                Archive All {timeFilter !== 'all' && `(${timeFilter})`}
                {unreadOnly && ' Unread'}
              </button>
              <button
                onClick={() => handleBulkAction('delete', 'filtered')}
                className="btn btn-small btn-danger"
                disabled={filteredEmails.length === 0}
              >
                Delete All {timeFilter !== 'all' && `(${timeFilter})`}
                {unreadOnly && ' Unread'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Email Table */}
      <div className="table-wrapper">
        <table className="category-table">
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  checked={selected.size === filteredEmails.length && filteredEmails.length > 0}
                  onChange={(e) => (e.target.checked ? selectAll() : selectNone())}
                />
              </th>
              <th onClick={() => handleSort('senderName')} className="sortable">
                Sender
                {sortField === 'senderName' && (sortOrder === 'asc' ? ' ▲' : ' ▼')}
              </th>
              <th onClick={() => handleSort('subject')} className="sortable">
                Subject
                {sortField === 'subject' && (sortOrder === 'asc' ? ' ▲' : ' ▼')}
              </th>
              <th onClick={() => handleSort('date')} className="sortable">
                Date
                {sortField === 'date' && (sortOrder === 'asc' ? ' ▲' : ' ▼')}
              </th>
              <th>Read</th>
            </tr>
          </thead>
          <tbody>
            {filteredEmails.map((email) => (
              <tr
                key={email.id}
                className={`
                  ${selected.has(email.id) ? 'selected' : ''}
                  ${email.isUnread ? 'unread' : ''}
                  ${email.isProtected ? 'protected' : ''}
                `}
              >
                <td>
                  <input
                    type="checkbox"
                    checked={selected.has(email.id)}
                    onChange={() => toggleSelect(email.id)}
                  />
                </td>
                <td className="sender-cell">
                  <div className="sender-name">{email.senderName}</div>
                  <div className="sender-email">{email.senderEmail}</div>
                  {onNavigate && (
                    <button
                      className="cross-nav-link"
                      onClick={() => onNavigate('senders', { search: email.senderEmail })}
                    >
                      👤 View sender profile
                    </button>
                  )}
                </td>
                <td className="subject-cell">{email.subject || '(no subject)'}</td>
                <td>{formatDate(email.date)}</td>
                <td>
                  {email.isUnread ? (
                    <span className="unread-dot" title="Unread">●</span>
                  ) : (
                    <span className="read-check">✓</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {filteredEmails.length === 0 && (
        <div className="no-results">No emails match your filters</div>
      )}

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="modal-overlay">
          <div className="modal">
            <h2>
              {showConfirmModal.action === 'archive' ? 'Archive' : 'Delete'} Emails
            </h2>
            <div className="modal-content">
              <p>
                <strong>{showConfirmModal.count.toLocaleString()}</strong> emails will be{' '}
                {showConfirmModal.action === 'archive' ? 'archived' : 'moved to trash'}
              </p>
              <p>Total size: {formatBytes(showConfirmModal.size)}</p>

              {showConfirmModal.action === 'delete' && showConfirmModal.isProtectedCategory && (
                <div className="warning-box">
                  <h4>⚠️ Warning: Protected Category</h4>
                  <p>{showConfirmModal.warningMessage}</p>
                </div>
              )}

              {showConfirmModal.action === 'delete' && showConfirmModal.protectedCount > 0 && (
                <div className="warning-box">
                  <h4>⚠️ Warning: Protected Senders</h4>
                  <p>
                    {showConfirmModal.protectedCount} emails are from protected senders
                    (banks, government, etc.)
                  </p>
                </div>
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
                className={`btn ${showConfirmModal.action === 'delete' ? 'btn-danger' : 'btn-primary'}`}
                disabled={actionInProgress}
              >
                {actionInProgress ? 'Processing...' : `Confirm ${showConfirmModal.action === 'archive' ? 'Archive' : 'Delete'}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

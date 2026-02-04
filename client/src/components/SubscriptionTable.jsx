import { useState, useMemo } from 'react';

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleDateString();
}

const categoryColors = {
  marketing: '#ef4444',
  newsletter: '#3b82f6',
  transactional: '#10b981',
  social: '#8b5cf6',
  finance: '#f59e0b',
  other: '#6b7280',
};

export function SubscriptionTable({
  subscriptions,
  selected,
  onToggleSelect,
  onSelectAll,
  onSelectNone,
  onInvertSelection,
  onNavigate,
}) {
  const [sortField, setSortField] = useState('emailCount');
  const [sortDir, setSortDir] = useState('desc');
  const [statusFilter, setStatusFilter] = useState('active');
  const [filters, setFilters] = useState({
    search: '',
    category: '',
    unsubscribeAvailable: '',
  });

  // Count subscriptions by status
  const statusCounts = useMemo(() => {
    const counts = {
      active: 0,
      manual_required: 0,
      unsubscribed: 0,
      deleted: 0,
    };

    subscriptions.forEach((s) => {
      if (s.status === 'manual_required') {
        counts.manual_required++;
      } else if (s.status === 'unsubscribed') {
        counts.unsubscribed++;
      } else if (s.status === 'deleted') {
        counts.deleted++;
      } else {
        // 'none', 'keep', or any other status is considered active
        counts.active++;
      }
    });

    return counts;
  }, [subscriptions]);

  const filteredSubs = useMemo(() => {
    return subscriptions.filter((s) => {
      // Status filter (tabs)
      if (statusFilter === 'active') {
        // Active = not unsubscribed, not deleted, not manual_required
        if (s.status === 'unsubscribed' || s.status === 'deleted' || s.status === 'manual_required') {
          return false;
        }
      } else if (statusFilter === 'manual_required') {
        if (s.status !== 'manual_required') return false;
      } else if (statusFilter === 'unsubscribed') {
        if (s.status !== 'unsubscribed') return false;
      } else if (statusFilter === 'deleted') {
        if (s.status !== 'deleted') return false;
      }

      // Search filter
      if (filters.search) {
        const search = filters.search.toLowerCase();
        if (
          !s.senderEmail.toLowerCase().includes(search) &&
          !s.senderName.toLowerCase().includes(search)
        ) {
          return false;
        }
      }

      // Category filter
      if (filters.category && s.category !== filters.category) {
        return false;
      }

      // Unsubscribe filter
      if (filters.unsubscribeAvailable === 'yes' && s.unsubscribeMethod === 'none') {
        return false;
      }
      if (filters.unsubscribeAvailable === 'no' && s.unsubscribeMethod !== 'none') {
        return false;
      }

      return true;
    });
  }, [subscriptions, statusFilter, filters]);

  const sortedSubs = useMemo(() => {
    return [...filteredSubs].sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];

      if (sortField === 'lastEmailDate' || sortField === 'firstEmailDate') {
        aVal = new Date(aVal || 0).getTime();
        bVal = new Date(bVal || 0).getTime();
      }

      if (typeof aVal === 'string') {
        aVal = aVal.toLowerCase();
        bVal = bVal.toLowerCase();
      }

      if (aVal < bVal) return sortDir === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filteredSubs, sortField, sortDir]);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  const renderSortHeader = (field, children) => (
    <th onClick={() => handleSort(field)} className="sortable">
      {children}
      {sortField === field && (
        <span className="sort-indicator">{sortDir === 'asc' ? ' ▲' : ' ▼'}</span>
      )}
    </th>
  );

  // Only allow selection on active subscriptions
  const selectableIds = filteredSubs
    .filter(() => statusFilter === 'active')
    .map((s) => s.id);
  const allSelected = selectableIds.length > 0 && selectableIds.every((id) => selected.has(id));
  const someSelected = selectableIds.some((id) => selected.has(id));

  return (
    <div className="subscription-table-container">
      {/* Status Tabs */}
      <div className="status-tabs">
        <button
          className={`status-tab ${statusFilter === 'active' ? 'active' : ''}`}
          onClick={() => setStatusFilter('active')}
        >
          Active
          <span className="tab-count">{statusCounts.active}</span>
        </button>
        <button
          className={`status-tab manual ${statusFilter === 'manual_required' ? 'active' : ''}`}
          onClick={() => setStatusFilter('manual_required')}
        >
          Manual Required
          <span className="tab-count">{statusCounts.manual_required}</span>
        </button>
        <button
          className={`status-tab ${statusFilter === 'unsubscribed' ? 'active' : ''}`}
          onClick={() => setStatusFilter('unsubscribed')}
        >
          Unsubscribed
          <span className="tab-count">{statusCounts.unsubscribed}</span>
        </button>
        <button
          className={`status-tab ${statusFilter === 'deleted' ? 'active' : ''}`}
          onClick={() => setStatusFilter('deleted')}
        >
          Deleted
          <span className="tab-count">{statusCounts.deleted}</span>
        </button>
      </div>

      <div className="table-filters">
        <input
          type="text"
          placeholder="Search sender..."
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
          className="filter-input"
        />
        <select
          value={filters.category}
          onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
          className="filter-select"
        >
          <option value="">All Categories</option>
          <option value="marketing">Marketing</option>
          <option value="newsletter">Newsletter</option>
          <option value="transactional">Transactional</option>
          <option value="social">Social</option>
          <option value="finance">Finance</option>
          <option value="other">Other</option>
        </select>
        <select
          value={filters.unsubscribeAvailable}
          onChange={(e) => setFilters((f) => ({ ...f, unsubscribeAvailable: e.target.value }))}
          className="filter-select"
        >
          <option value="">Unsubscribe: Any</option>
          <option value="yes">Has Unsubscribe</option>
          <option value="no">No Unsubscribe</option>
        </select>
      </div>

      {statusFilter === 'active' && (
        <div className="selection-controls">
          <button onClick={() => onSelectAll(selectableIds)} className="btn btn-small">
            Select All ({selectableIds.length})
          </button>
          <button onClick={onSelectNone} className="btn btn-small">
            Select None
          </button>
          <button onClick={() => onInvertSelection(selectableIds)} className="btn btn-small">
            Invert
          </button>
        </div>
      )}

      {/* Manual Required Banner */}
      {statusFilter === 'manual_required' && sortedSubs.length > 0 && (
        <div className="manual-required-banner">
          These subscriptions require manual unsubscription. Click the link in each row to open the unsubscribe page.
        </div>
      )}

      <div className="table-wrapper">
        <table className="subscription-table">
          <thead>
            <tr>
              {statusFilter === 'active' && (
                <th>
                  <input
                    type="checkbox"
                    checked={allSelected}
                    ref={(el) => el && (el.indeterminate = someSelected && !allSelected)}
                    onChange={(e) =>
                      e.target.checked ? onSelectAll(selectableIds) : onSelectNone()
                    }
                  />
                </th>
              )}
              {renderSortHeader("senderName", "Sender")}
              {renderSortHeader("category", "Category")}
              {renderSortHeader("emailCount", "Emails")}
              {renderSortHeader("lastEmailDate", "Last Received")}
              {renderSortHeader("frequency", "Frequency")}
              {renderSortHeader("storageSizeBytes", "Storage")}
              {statusFilter === 'active' && <th>Unsub</th>}
              {statusFilter === 'manual_required' && <th>Action</th>}
              {statusFilter === 'active' && <th>Status</th>}
            </tr>
          </thead>
          <tbody>
            {sortedSubs.map((sub) => (
              <tr
                key={sub.id}
                className={`
                  ${selected.has(sub.id) ? 'selected' : ''}
                  ${sub.isProtected ? 'protected' : ''}
                  ${sub.status === 'keep' ? 'kept' : ''}
                  ${sub.status === 'deleted' ? 'deleted-row' : ''}
                  ${sub.status === 'manual_required' ? 'manual-row' : ''}
                `}
              >
                {statusFilter === 'active' && (
                  <td>
                    <input
                      type="checkbox"
                      checked={selected.has(sub.id)}
                      onChange={() => onToggleSelect(sub.id)}
                    />
                  </td>
                )}
                <td className="sender-cell">
                  <div className="sender-name">{sub.senderName}</div>
                  <div className="sender-email">{sub.senderEmail}</div>
                  {onNavigate && (
                    <button
                      className="cross-nav-link"
                      onClick={() => onNavigate('senders', { search: sub.senderEmail })}
                    >
                      👤 See all emails from sender
                    </button>
                  )}
                </td>
                <td>
                  <span
                    className="category-badge"
                    style={{ backgroundColor: categoryColors[sub.category] }}
                  >
                    {sub.category}
                  </span>
                </td>
                <td>{sub.emailCount.toLocaleString()}</td>
                <td>{formatDate(sub.lastEmailDate)}</td>
                <td>{sub.frequency}</td>
                <td>{formatBytes(sub.storageSizeBytes)}</td>
                {statusFilter === 'active' && (
                  <td>
                    {sub.unsubscribeMethod === 'header' && <span className="unsub-yes">✓</span>}
                    {sub.unsubscribeMethod === 'link' && <span className="unsub-maybe">⚠</span>}
                    {sub.unsubscribeMethod === 'none' && <span className="unsub-no">✗</span>}
                  </td>
                )}
                {statusFilter === 'manual_required' && (
                  <td>
                    <a
                      href={sub.unsubscribeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-small btn-warning"
                    >
                      Unsubscribe
                    </a>
                  </td>
                )}
                {statusFilter === 'active' && (
                  <td>
                    {sub.isProtected && <span className="status-badge protected">Protected</span>}
                    {sub.status === 'keep' && <span className="status-badge keep">Keep</span>}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {sortedSubs.length === 0 && (
        <div className="no-results">
          {statusFilter === 'active' && 'No active subscriptions'}
          {statusFilter === 'manual_required' && 'No subscriptions requiring manual action'}
          {statusFilter === 'unsubscribed' && 'No unsubscribed senders yet'}
          {statusFilter === 'deleted' && 'No deleted senders yet'}
        </div>
      )}
    </div>
  );
}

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
  try {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  } catch {
    return '-';
  }
}

export function CleanupPreview({ data, onConfirm, onCancel }) {
  const [selected, setSelected] = useState(
    () => new Set(data.emails?.map(e => e.id) || [])
  );
  const [sortField, setSortField] = useState('date');
  const [sortOrder, setSortOrder] = useState('desc');
  const [search, setSearch] = useState('');

  const sortedEmails = useMemo(() => {
    let emails = [...(data.emails || [])];

    // Apply search filter
    if (search) {
      const searchLower = search.toLowerCase();
      emails = emails.filter(e =>
        e.subject?.toLowerCase().includes(searchLower) ||
        e.from?.email?.toLowerCase().includes(searchLower) ||
        e.from?.name?.toLowerCase().includes(searchLower)
      );
    }

    // Apply sorting
    emails.sort((a, b) => {
      let aVal, bVal;
      switch (sortField) {
        case 'date':
          aVal = new Date(a.date || 0).getTime();
          bVal = new Date(b.date || 0).getTime();
          break;
        case 'from':
          aVal = (a.from?.name || a.from?.email || '').toLowerCase();
          bVal = (b.from?.name || b.from?.email || '').toLowerCase();
          break;
        case 'subject':
          aVal = (a.subject || '').toLowerCase();
          bVal = (b.subject || '').toLowerCase();
          break;
        case 'size':
          aVal = a.size || 0;
          bVal = b.size || 0;
          break;
        default:
          return 0;
      }
      if (sortOrder === 'desc') {
        return bVal > aVal ? 1 : bVal < aVal ? -1 : 0;
      }
      return aVal > bVal ? 1 : aVal < bVal ? -1 : 0;
    });

    return emails;
  }, [data.emails, search, sortField, sortOrder]);

  const selectedEmails = useMemo(() =>
    sortedEmails.filter(e => selected.has(e.id)),
    [sortedEmails, selected]
  );

  const totalSelectedSize = useMemo(() =>
    selectedEmails.reduce((sum, e) => sum + (e.size || 0), 0),
    [selectedEmails]
  );

  const toggleSelect = (id) => {
    setSelected(prev => {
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
    setSelected(new Set(sortedEmails.map(e => e.id)));
  };

  const selectNone = () => {
    setSelected(new Set());
  };

  const handleSort = (field) => {
    if (sortField === field) {
      setSortOrder(o => o === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  };

  const handleConfirm = () => {
    onConfirm(Array.from(selected));
  };

  return (
    <div className="cleanup-preview">
      <div className="preview-header">
        <button onClick={onCancel} className="btn btn-secondary back-btn">
          Back
        </button>
        <div className="preview-title">
          <h2>{data.actionLabel || 'Cleanup Preview'}</h2>
          <p>
            {data.totalCount?.toLocaleString()} emails match your criteria.
            Review and deselect any you want to keep.
          </p>
        </div>
      </div>

      <div className="preview-controls">
        <div className="selection-controls">
          <button onClick={selectAll} className="btn btn-small">Select All</button>
          <button onClick={selectNone} className="btn btn-small">Select None</button>
          <span className="selection-count">
            {selected.size} of {sortedEmails.length} selected
          </span>
        </div>
        <input
          type="text"
          placeholder="Search emails..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="search-input"
        />
      </div>

      <div className="preview-table-wrapper">
        <table className="preview-table">
          <thead>
            <tr>
              <th>
                <input
                  type="checkbox"
                  checked={selected.size === sortedEmails.length && sortedEmails.length > 0}
                  onChange={(e) => e.target.checked ? selectAll() : selectNone()}
                />
              </th>
              <th
                className="sortable"
                onClick={() => handleSort('from')}
              >
                From {sortField === 'from' && (sortOrder === 'asc' ? ' ▲' : ' ▼')}
              </th>
              <th
                className="sortable"
                onClick={() => handleSort('subject')}
              >
                Subject {sortField === 'subject' && (sortOrder === 'asc' ? ' ▲' : ' ▼')}
              </th>
              <th
                className="sortable"
                onClick={() => handleSort('date')}
              >
                Date {sortField === 'date' && (sortOrder === 'asc' ? ' ▲' : ' ▼')}
              </th>
              <th
                className="sortable"
                onClick={() => handleSort('size')}
              >
                Size {sortField === 'size' && (sortOrder === 'asc' ? ' ▲' : ' ▼')}
              </th>
            </tr>
          </thead>
          <tbody>
            {sortedEmails.map(email => (
              <tr
                key={email.id}
                className={`
                  ${selected.has(email.id) ? 'selected' : ''}
                  ${email.isUnread ? 'unread' : ''}
                  ${email.isStarred ? 'starred' : ''}
                `}
              >
                <td>
                  <input
                    type="checkbox"
                    checked={selected.has(email.id)}
                    onChange={() => toggleSelect(email.id)}
                  />
                </td>
                <td className="from-cell">
                  <div className="from-name">{email.from?.name || email.from?.email}</div>
                  <div className="from-email">{email.from?.email}</div>
                </td>
                <td className="subject-cell">
                  {email.isStarred && <span className="star-indicator">★</span>}
                  {email.isUnread && <span className="unread-indicator">●</span>}
                  {email.subject || '(no subject)'}
                </td>
                <td className="date-cell">{formatDate(email.date)}</td>
                <td className="size-cell">{formatBytes(email.size || 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {sortedEmails.length === 0 && (
          <div className="no-results">
            {search ? 'No emails match your search' : 'No emails to preview'}
          </div>
        )}
      </div>

      <div className="preview-footer">
        <div className="preview-summary">
          <span className="summary-count">
            {selected.size} emails selected
          </span>
          <span className="summary-size">
            {formatBytes(totalSelectedSize)} will be freed
          </span>
        </div>
        <div className="preview-actions">
          <button onClick={onCancel} className="btn btn-secondary">
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            className="btn btn-danger"
            disabled={selected.size === 0}
          >
            Delete {selected.size} Emails
          </button>
        </div>
      </div>
    </div>
  );
}

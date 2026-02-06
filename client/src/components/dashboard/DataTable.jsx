import { useMemo, useState } from 'react';

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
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
  if (value === undefined || value === null) return '-';
  return `${Math.round(value * 100)}%`;
}

// Column definitions for different data types
const COLUMN_CONFIGS = {
  subscriptions: [
    { id: 'select', label: '', width: '40px', type: 'checkbox' },
    { id: 'senderName', label: 'Sender', width: '1fr', sortable: true },
    { id: 'senderEmail', label: 'Email', width: '1fr', sortable: true },
    { id: 'emailCount', label: 'Emails', width: '80px', sortable: true, align: 'right' },
    { id: 'storageSizeBytes', label: 'Size', width: '80px', sortable: true, align: 'right', format: formatBytes },
    { id: 'category', label: 'Category', width: '120px', sortable: true },
    { id: 'status', label: 'Status', width: '100px' }
  ],
  senders: [
    { id: 'select', label: '', width: '40px', type: 'checkbox' },
    { id: 'name', label: 'Sender', width: '1fr', sortable: true },
    { id: 'email', label: 'Email', width: '1fr', sortable: true },
    { id: 'totalEmails', label: 'Emails', width: '80px', sortable: true, align: 'right' },
    { id: 'readRate', label: 'Read', width: '70px', sortable: true, align: 'right', format: formatPercent },
    { id: 'replyRate', label: 'Reply', width: '70px', sortable: true, align: 'right', format: formatPercent },
    { id: 'lastEmailDate', label: 'Last Email', width: '100px', sortable: true, format: formatDate }
  ],
  categories: [
    { id: 'select', label: '', width: '40px', type: 'checkbox' },
    { id: 'from', label: 'From', width: '1fr', sortable: true },
    { id: 'subject', label: 'Subject', width: '2fr', sortable: true },
    { id: 'date', label: 'Date', width: '100px', sortable: true, format: formatDate },
    { id: 'sizeEstimate', label: 'Size', width: '80px', sortable: true, align: 'right', format: formatBytes }
  ]
};

export function DataTable({
  type = 'subscriptions',
  data = [],
  selected = new Set(),
  onToggleSelect,
  onSelectAll,
  onSelectNone,
  onRowClick,
  emptyMessage = 'No data available'
}) {
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });

  const columns = COLUMN_CONFIGS[type] || COLUMN_CONFIGS.subscriptions;

  const sortedData = useMemo(() => {
    if (!sortConfig.key) return data;

    return [...data].sort((a, b) => {
      const aVal = a[sortConfig.key];
      const bVal = b[sortConfig.key];

      if (aVal === bVal) return 0;
      if (aVal === null || aVal === undefined) return 1;
      if (bVal === null || bVal === undefined) return -1;

      const comparison = aVal < bVal ? -1 : 1;
      return sortConfig.direction === 'asc' ? comparison : -comparison;
    });
  }, [data, sortConfig]);

  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
  };

  const allSelected = data.length > 0 && data.every((item) => selected.has(item.id));
  const someSelected = data.some((item) => selected.has(item.id));

  const handleHeaderCheckbox = () => {
    if (allSelected) {
      onSelectNone?.();
    } else {
      onSelectAll?.();
    }
  };

  const getRowId = (row) => row.id || row.email || row.senderEmail;

  const getCellValue = (row, column) => {
    const value = row[column.id];
    if (column.format) {
      return column.format(value);
    }
    return value || '-';
  };

  const getStatusBadge = (status) => {
    if (!status || status === 'none') return null;
    const statusClasses = {
      keep: 'status-badge keep',
      unsubscribed: 'status-badge unsubscribed',
      deleted: 'status-badge deleted',
      protected: 'status-badge protected'
    };
    return (
      <span className={statusClasses[status] || 'status-badge'}>
        {status}
      </span>
    );
  };

  const gridTemplateColumns = columns.map((col) => col.width).join(' ');

  if (data.length === 0) {
    return (
      <div className="data-table-empty">
        <p>{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="data-table-container">
      <div className="data-table" style={{ '--grid-columns': gridTemplateColumns }}>
        {/* Header */}
        <div className="data-table-header">
          {columns.map((column) => (
            <div
              key={column.id}
              className={`data-table-cell header-cell ${column.align === 'right' ? 'align-right' : ''} ${column.sortable ? 'sortable' : ''}`}
              onClick={column.sortable ? () => handleSort(column.id) : undefined}
            >
              {column.type === 'checkbox' ? (
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = someSelected && !allSelected;
                  }}
                  onChange={handleHeaderCheckbox}
                  aria-label="Select all"
                />
              ) : (
                <>
                  {column.label}
                  {sortConfig.key === column.id && (
                    <span className="sort-indicator">
                      {sortConfig.direction === 'asc' ? ' ↑' : ' ↓'}
                    </span>
                  )}
                </>
              )}
            </div>
          ))}
        </div>

        {/* Body */}
        <div className="data-table-body">
          {sortedData.map((row) => {
            const rowId = getRowId(row);
            const isSelected = selected.has(rowId);

            return (
              <div
                key={rowId}
                className={`data-table-row ${isSelected ? 'selected' : ''} ${row.isProtected ? 'protected' : ''}`}
                onClick={() => onRowClick?.(row)}
              >
                {columns.map((column) => (
                  <div
                    key={column.id}
                    className={`data-table-cell ${column.align === 'right' ? 'align-right' : ''}`}
                  >
                    {column.type === 'checkbox' ? (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => {
                          e.stopPropagation();
                          onToggleSelect?.(rowId);
                        }}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Select ${row.senderName || row.name || row.email}`}
                      />
                    ) : column.id === 'status' ? (
                      getStatusBadge(row.status)
                    ) : column.id === 'category' ? (
                      <span className={`category-badge ${row.category || 'other'}`}>
                        {row.category || 'Other'}
                      </span>
                    ) : (
                      getCellValue(row, column)
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

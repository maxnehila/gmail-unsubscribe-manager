import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../services/api';

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

const AGE_OPTIONS = [
  { value: 0, label: 'Any age' },
  { value: 30, label: 'Older than 30 days' },
  { value: 60, label: 'Older than 60 days' },
  { value: 90, label: 'Older than 90 days' },
  { value: 180, label: 'Older than 6 months' },
  { value: 365, label: 'Older than 1 year' },
  { value: 730, label: 'Older than 2 years' }
];

const READ_STATUS_OPTIONS = [
  { value: 'all', label: 'All emails' },
  { value: 'read', label: 'Read only' },
  { value: 'unread', label: 'Unread only' }
];

const ATTACHMENT_SIZE_OPTIONS = [
  { value: 0, label: 'Any size' },
  { value: 1, label: '> 1 MB' },
  { value: 5, label: '> 5 MB' },
  { value: 10, label: '> 10 MB' },
  { value: 25, label: '> 25 MB' }
];

export function CustomCleanupBuilder({ onPreview }) {
  const [criteria, setCriteria] = useState({
    olderThanDays: 0,
    readStatus: 'all',
    neverReplied: false,
    fromNonReplySenders: false,
    minAttachmentSize: 0,
    excludeSubscriptions: false,
    excludeStarred: true,
    excludeContacts: true,
    excludeFinancial: true
  });

  const [previewCount, setPreviewCount] = useState(null);
  const [previewStorage, setPreviewStorage] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState(null);
  const debounceRef = useRef(null);

  // Fetch preview count when criteria changes
  const fetchPreview = useCallback(async () => {
    // Only fetch if at least one meaningful filter is set
    const hasFilter = criteria.olderThanDays > 0 ||
      criteria.readStatus !== 'all' ||
      criteria.neverReplied ||
      criteria.fromNonReplySenders ||
      criteria.minAttachmentSize > 0;

    if (!hasFilter) {
      setPreviewCount(null);
      setPreviewStorage(null);
      return;
    }

    setPreviewLoading(true);
    setPreviewError(null);

    try {
      const result = await api.previewCleanup(criteria, 1);
      setPreviewCount(result.totalCount);
      // Estimate storage based on count and average email size
      setPreviewStorage(result.totalCount * 50000); // ~50KB average
    } catch (err) {
      setPreviewError(err.message);
      setPreviewCount(null);
      setPreviewStorage(null);
    } finally {
      setPreviewLoading(false);
    }
  }, [criteria]);

  useEffect(() => {
    // Debounce preview fetching
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    debounceRef.current = setTimeout(fetchPreview, 500);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [fetchPreview]);

  const handleChange = (field, value) => {
    setCriteria(prev => ({ ...prev, [field]: value }));
  };

  const handlePreview = () => {
    onPreview(criteria);
  };

  const hasAnyCriteria = criteria.olderThanDays > 0 ||
    criteria.readStatus !== 'all' ||
    criteria.neverReplied ||
    criteria.fromNonReplySenders ||
    criteria.minAttachmentSize > 0;

  return (
    <div className="custom-cleanup-builder">
      <div className="criteria-grid">
        {/* Age Filter */}
        <div className="criteria-group">
          <label>Email Age</label>
          <select
            value={criteria.olderThanDays}
            onChange={(e) => handleChange('olderThanDays', Number(e.target.value))}
          >
            {AGE_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        {/* Read Status Filter */}
        <div className="criteria-group">
          <label>Read Status</label>
          <select
            value={criteria.readStatus}
            onChange={(e) => handleChange('readStatus', e.target.value)}
          >
            {READ_STATUS_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        {/* Attachment Size Filter */}
        <div className="criteria-group">
          <label>Attachment Size</label>
          <select
            value={criteria.minAttachmentSize}
            onChange={(e) => handleChange('minAttachmentSize', Number(e.target.value))}
          >
            {ATTACHMENT_SIZE_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Checkbox Filters */}
      <div className="criteria-checkboxes">
        <label className="checkbox-item">
          <input
            type="checkbox"
            checked={criteria.neverReplied}
            onChange={(e) => handleChange('neverReplied', e.target.checked)}
          />
          <span>Never replied to</span>
          <span className="checkbox-hint">Emails from senders you've never responded to</span>
        </label>

        <label className="checkbox-item">
          <input
            type="checkbox"
            checked={criteria.fromNonReplySenders}
            onChange={(e) => handleChange('fromNonReplySenders', e.target.checked)}
          />
          <span>From senders you never reply to</span>
          <span className="checkbox-hint">Senders with 0% reply rate</span>
        </label>

        <label className="checkbox-item">
          <input
            type="checkbox"
            checked={criteria.excludeSubscriptions}
            onChange={(e) => handleChange('excludeSubscriptions', e.target.checked)}
          />
          <span>Exclude subscriptions</span>
          <span className="checkbox-hint">Skip newsletters and mailing lists</span>
        </label>
      </div>

      {/* Protection Toggles */}
      <div className="protection-toggles">
        <h4>Protect from deletion</h4>
        <div className="protection-grid">
          <label className="toggle-item">
            <input
              type="checkbox"
              checked={criteria.excludeStarred}
              onChange={(e) => handleChange('excludeStarred', e.target.checked)}
            />
            <span>Starred emails</span>
          </label>

          <label className="toggle-item">
            <input
              type="checkbox"
              checked={criteria.excludeContacts}
              onChange={(e) => handleChange('excludeContacts', e.target.checked)}
            />
            <span>From contacts</span>
          </label>

          <label className="toggle-item">
            <input
              type="checkbox"
              checked={criteria.excludeFinancial}
              onChange={(e) => handleChange('excludeFinancial', e.target.checked)}
            />
            <span>Financial emails</span>
          </label>
        </div>
      </div>

      {/* Preview Summary */}
      <div className="preview-summary">
        {previewLoading && (
          <div className="preview-loading">Calculating...</div>
        )}
        {previewError && (
          <div className="preview-error">{previewError}</div>
        )}
        {!previewLoading && previewCount !== null && (
          <div className="preview-stats">
            <span className="preview-count">
              ~{previewCount.toLocaleString()} emails
            </span>
            <span className="preview-storage">
              ~{formatBytes(previewStorage)}
            </span>
          </div>
        )}
        {!hasAnyCriteria && (
          <div className="preview-hint">
            Select at least one filter to see matching emails
          </div>
        )}
      </div>

      {/* Preview Button */}
      <div className="builder-actions">
        <button
          onClick={handlePreview}
          className="btn btn-primary btn-large"
          disabled={!hasAnyCriteria || previewLoading}
        >
          Preview Emails
        </button>
      </div>
    </div>
  );
}

import { useState, useMemo } from 'react';
import { useScan } from '../../context/ScanContext';
import { DataTable } from './DataTable';

const FILTER_OPTIONS = [
  { id: 'all', label: 'All Senders' },
  { id: 'neverReplied', label: 'Never Replied' },
  { id: 'neverRead', label: 'Never Read' },
  { id: 'inactive', label: 'Inactive (6+ months)' },
  { id: 'lowEngagement', label: 'Low Engagement' },
  { id: 'highVolume', label: 'High Volume (50+)' }
];

export function SendersSection({
  selected,
  onToggleSelect,
  onSelectAll,
  onSelectNone,
  filter: initialFilter
}) {
  const { hasScanData, getSenders } = useScan();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState(initialFilter || 'all');

  const senders = getSenders();

  const filteredSenders = useMemo(() => {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    return senders.filter((sender) => {
      // Search filter
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const matchesName = sender.name?.toLowerCase().includes(query);
        const matchesEmail = sender.email?.toLowerCase().includes(query);
        if (!matchesName && !matchesEmail) return false;
      }

      // Category filter
      switch (activeFilter) {
        case 'neverReplied':
          return sender.replyRate === 0 && sender.totalEmails >= 3;
        case 'neverRead':
          return sender.readRate === 0 && sender.totalEmails >= 5;
        case 'inactive':
          if (!sender.lastEmailDate) return false;
          return new Date(sender.lastEmailDate) < sixMonthsAgo;
        case 'lowEngagement':
          return sender.readRate < 0.1 && sender.replyRate === 0;
        case 'highVolume':
          return sender.totalEmails >= 50;
        default:
          return true;
      }
    });
  }, [senders, searchQuery, activeFilter]);

  if (!hasScanData || senders.length === 0) {
    return (
      <div className="section-empty">
        <h3>No Sender Data</h3>
        <p>Run a scan from the overview to analyze senders in your inbox.</p>
      </div>
    );
  }

  const handleSelectAll = () => {
    const ids = filteredSenders.map((s) => s.id || s.email);
    onSelectAll?.(ids);
  };

  return (
    <div className="senders-section">
      <div className="section-toolbar">
        <div className="search-box">
          <input
            type="text"
            placeholder="Search senders..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-input"
          />
        </div>

        <div className="filter-chips">
          {FILTER_OPTIONS.map((option) => (
            <button
              key={option.id}
              className={`filter-chip ${activeFilter === option.id ? 'active' : ''}`}
              onClick={() => setActiveFilter(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="result-count">
          {filteredSenders.length} of {senders.length} senders
        </div>
      </div>

      <DataTable
        type="senders"
        data={filteredSenders}
        selected={selected}
        onToggleSelect={onToggleSelect}
        onSelectAll={handleSelectAll}
        onSelectNone={onSelectNone}
        emptyMessage="No senders match your filters"
      />
    </div>
  );
}

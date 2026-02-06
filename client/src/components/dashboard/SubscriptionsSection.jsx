import { useState, useMemo } from 'react';
import { useScan } from '../../context/ScanContext';
import { DataTable } from './DataTable';

export function SubscriptionsSection({
  selected,
  onToggleSelect,
  onSelectAll,
  onSelectNone,
  filter
}) {
  const { hasScanData, getSubscriptions } = useScan();
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState(filter || 'all');
  const [statusFilter, setStatusFilter] = useState('all');

  const subscriptions = getSubscriptions();

  const filteredSubscriptions = useMemo(() => {
    return subscriptions.filter((sub) => {
      // Search filter
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const matchesName = sub.senderName?.toLowerCase().includes(query);
        const matchesEmail = sub.senderEmail?.toLowerCase().includes(query);
        if (!matchesName && !matchesEmail) return false;
      }

      // Category filter
      if (categoryFilter !== 'all') {
        if (sub.category !== categoryFilter) return false;
      }

      // Status filter
      if (statusFilter !== 'all') {
        if (statusFilter === 'none' && sub.status && sub.status !== 'none') return false;
        if (statusFilter !== 'none' && sub.status !== statusFilter) return false;
      }

      return true;
    });
  }, [subscriptions, searchQuery, categoryFilter, statusFilter]);

  const categories = useMemo(() => {
    const cats = new Set(subscriptions.map((s) => s.category).filter(Boolean));
    return ['all', ...Array.from(cats).sort()];
  }, [subscriptions]);

  if (!hasScanData || subscriptions.length === 0) {
    return (
      <div className="section-empty">
        <h3>No Subscriptions Found</h3>
        <p>Run a scan from the overview to detect subscriptions in your inbox.</p>
      </div>
    );
  }

  // Handle select all for filtered list
  const handleSelectAll = () => {
    const ids = filteredSubscriptions.map((s) => s.id);
    onSelectAll?.(ids);
  };

  const handleSelectNone = () => {
    onSelectNone?.();
  };

  return (
    <div className="subscriptions-section">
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

        <div className="filter-group">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="filter-select"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'all' ? 'All Categories' : cat}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="filter-select"
          >
            <option value="all">All Status</option>
            <option value="none">No Action</option>
            <option value="keep">Kept</option>
            <option value="unsubscribed">Unsubscribed</option>
            <option value="deleted">Deleted</option>
          </select>
        </div>

        <div className="result-count">
          {filteredSubscriptions.length} of {subscriptions.length} subscriptions
        </div>
      </div>

      <DataTable
        type="subscriptions"
        data={filteredSubscriptions}
        selected={selected}
        onToggleSelect={onToggleSelect}
        onSelectAll={handleSelectAll}
        onSelectNone={handleSelectNone}
        emptyMessage="No subscriptions match your filters"
      />
    </div>
  );
}

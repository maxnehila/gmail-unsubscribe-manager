import { useState, useMemo } from 'react';
import { useScan } from '../../context/ScanContext';

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function formatNumber(num) {
  if (!num) return '0';
  return num.toLocaleString();
}

const CATEGORY_META = {
  promotional: { name: 'Promotional', icon: '🏷️', color: '#ef4444' },
  notifications: { name: 'Notifications', icon: '🔔', color: '#f97316' },
  social: { name: 'Social', icon: '👥', color: '#8b5cf6' },
  cold_outreach: { name: 'Cold Outreach', icon: '📨', color: '#ec4899' },
  reports: { name: 'Reports', icon: '📊', color: '#06b6d4' },
  shipping: { name: 'Shipping', icon: '📦', color: '#14b8a6' },
  receipts: { name: 'Receipts', icon: '🧾', color: '#22c55e', protected: true },
  calendar: { name: 'Calendar', icon: '📅', color: '#3b82f6', protected: true },
  other: { name: 'Other', icon: '📧', color: '#6b7280' }
};

export function CategoriesSection({ onCategorySelect }) {
  const { hasScanData, getCategories } = useScan();
  const [selectedCategory, setSelectedCategory] = useState(null);

  const categoriesData = getCategories();

  const categories = useMemo(() => {
    if (!categoriesData?.stats) return [];

    return Object.entries(categoriesData.stats)
      .filter(([key]) => key !== 'total')
      .map(([key, stats]) => {
        const meta = CATEGORY_META[key] || CATEGORY_META.other;
        return {
          id: key,
          ...meta,
          count: stats.count || 0,
          sizeBytes: stats.sizeBytes || 0,
          unreadCount: stats.unreadCount || 0
        };
      })
      .filter((cat) => cat.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [categoriesData]);

  const totalStats = categoriesData?.stats?.total || { count: 0, sizeBytes: 0, unreadCount: 0 };

  if (!hasScanData) {
    return (
      <div className="section-empty">
        <h3>No Category Data</h3>
        <p>Run a scan from the overview to categorize your emails.</p>
      </div>
    );
  }

  const handleCategoryClick = (category) => {
    setSelectedCategory(category.id);
    onCategorySelect?.(category);
  };

  return (
    <div className="categories-section">
      <div className="categories-summary">
        <div className="summary-stat">
          <span className="summary-value">{formatNumber(totalStats.count)}</span>
          <span className="summary-label">Total Emails</span>
        </div>
        <div className="summary-stat">
          <span className="summary-value">{formatBytes(totalStats.sizeBytes)}</span>
          <span className="summary-label">Total Size</span>
        </div>
        <div className="summary-stat">
          <span className="summary-value">{formatNumber(totalStats.unreadCount)}</span>
          <span className="summary-label">Unread</span>
        </div>
      </div>

      <div className="categories-grid">
        {categories.map((category) => (
          <div
            key={category.id}
            className={`category-card ${selectedCategory === category.id ? 'selected' : ''} ${category.protected ? 'protected' : ''}`}
            onClick={() => handleCategoryClick(category)}
            style={{ borderLeftColor: category.color }}
          >
            <div className="category-header">
              <span className="category-icon">{category.icon}</span>
              <span className="category-name">{category.name}</span>
              {category.protected && <span className="protected-badge">Protected</span>}
            </div>

            <div className="category-stats">
              <div className="category-stat">
                <span className="stat-value">{formatNumber(category.count)}</span>
                <span className="stat-label">emails</span>
              </div>
              <div className="category-stat">
                <span className="stat-value">{formatBytes(category.sizeBytes)}</span>
                <span className="stat-label">size</span>
              </div>
              {category.unreadCount > 0 && (
                <div className="category-stat unread">
                  <span className="stat-value">{formatNumber(category.unreadCount)}</span>
                  <span className="stat-label">unread</span>
                </div>
              )}
            </div>

            <div className="category-actions">
              <button
                className="btn btn-small btn-outline"
                onClick={(e) => {
                  e.stopPropagation();
                  // TODO: Archive category
                }}
              >
                Archive All
              </button>
              <button
                className="btn btn-small btn-danger"
                onClick={(e) => {
                  e.stopPropagation();
                  // TODO: Delete category
                }}
              >
                Delete All
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

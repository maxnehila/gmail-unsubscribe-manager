import { useState, useMemo } from 'react';
import { useScan } from '../context/ScanContext';
import { CategoryDetail } from './CategoryDetail';

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

// Category metadata
const CATEGORY_META = {
  promotional: { name: 'Promotional', icon: '🏷️', color: '#ef4444' },
  notifications: { name: 'Notifications', icon: '🔔', color: '#f97316' },
  social: { name: 'Social', icon: '👥', color: '#8b5cf6' },
  cold_outreach: { name: 'Cold Outreach', icon: '📨', color: '#ec4899' },
  reports: { name: 'Reports & Analytics', icon: '📊', color: '#06b6d4' },
  shipping: { name: 'Shipping & Deliveries', icon: '📦', color: '#14b8a6' },
  receipts: { name: 'Receipts', icon: '🧾', color: '#22c55e', protected: true, warningMessage: 'Financial records - review carefully' },
  calendar: { name: 'Calendar', icon: '📅', color: '#3b82f6', protected: true, warningMessage: 'May contain important appointments' },
  other: { name: 'Other', icon: '📧', color: '#6b7280' }
};

export function CategoriesTab({ onNavigate }) {
  const { hasScanData, getCategories } = useScan();

  const [selectedCategory, setSelectedCategory] = useState(null);

  // Get categories from scan data
  const categoriesData = getCategories();

  // Build stats from scan data
  const stats = useMemo(() => {
    if (!categoriesData?.stats) return null;

    const result = {};

    for (const [catKey, catStats] of Object.entries(categoriesData.stats)) {
      if (catKey === 'total') {
        result.total = catStats;
        continue;
      }

      const meta = CATEGORY_META[catKey] || CATEGORY_META.other;
      result[catKey] = {
        ...meta,
        count: catStats.count || 0,
        sizeBytes: catStats.sizeBytes || 0,
        unreadCount: catStats.unreadCount || 0
      };
    }

    return result;
  }, [categoriesData]);

  const handleCategoryAction = async () => {
    // After an action, we might want to refresh data
    // For now, the scan data is the source of truth
  };

  if (selectedCategory) {
    return (
      <CategoryDetail
        category={selectedCategory}
        onBack={() => setSelectedCategory(null)}
        onAction={handleCategoryAction}
        onNavigate={onNavigate}
      />
    );
  }

  // No scan data - show prompt to scan
  if (!hasScanData || !stats || !stats.total || stats.total.count === 0) {
    return (
      <div className="categories-empty">
        <h3>Smart Categories</h3>
        <p>Run a scan from the Dashboard to categorize your emails.</p>
        <button
          onClick={() => onNavigate('dashboard')}
          className="btn btn-primary"
        >
          Go to Dashboard
        </button>
      </div>
    );
  }

  // Categories in display order
  const categoryOrder = [
    'promotional', 'notifications', 'social', 'cold_outreach',
    'reports', 'shipping', 'receipts', 'calendar', 'other'
  ];

  return (
    <div className="categories-tab">
      <div className="categories-header">
        <h3>Smart Categories</h3>
        <div className="categories-total">
          <span>{stats.total.count.toLocaleString()} emails</span>
          <span>{formatBytes(stats.total.sizeBytes)}</span>
          <span>{stats.total.unreadCount.toLocaleString()} unread</span>
        </div>
      </div>

      <div className="categories-grid">
        {categoryOrder.map((catKey) => {
          const cat = stats[catKey];
          if (!cat) return null;

          return (
            <div
              key={catKey}
              className={`category-card ${cat.count === 0 ? 'empty' : ''}`}
              onClick={() => cat.count > 0 && setSelectedCategory(catKey)}
              style={{ borderColor: cat.color }}
            >
              <div className="category-icon" style={{ backgroundColor: cat.color }}>
                {cat.icon}
              </div>
              <div className="category-info">
                <div className="category-name">{cat.name}</div>
                <div className="category-count">
                  {cat.count.toLocaleString()} emails
                </div>
                <div className="category-meta">
                  <span>{formatBytes(cat.sizeBytes)}</span>
                  {cat.unreadCount > 0 && (
                    <span className="unread-badge">{cat.unreadCount} unread</span>
                  )}
                </div>
              </div>
              {cat.protected && (
                <div className="protected-indicator" title={cat.warningMessage}>
                  ⚠️
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default CategoriesTab;

import { useScan } from '../../context/ScanContext';

const SIDEBAR_ITEMS = [
  { id: 'overview', label: 'Stats Overview', icon: '📊' },
  { id: 'subscriptions', label: 'Subscriptions', icon: '📬' },
  { id: 'categories', label: 'Categories', icon: '🏷️' },
  { id: 'senders', label: 'Senders', icon: '👤' },
  { id: 'inbox-cleanup', label: 'Inbox Cleanup', icon: '✨' }
];

export function Sidebar({ activeSection, onSectionChange, collapsed }) {
  const { getSubscriptions, getCategories, getSenders, hasScanData } = useScan();

  // Get counts for badges
  const getCounts = () => {
    if (!hasScanData) {
      return {
        overview: null,
        subscriptions: 0,
        categories: 0,
        senders: 0,
        'inbox-cleanup': null
      };
    }

    const subscriptions = getSubscriptions();
    const categories = getCategories();
    const senders = getSenders();

    // Count non-zero categories
    const categoryCount = Object.values(categories?.stats || {}).filter(
      (stat, key) => key !== 'total' && stat?.count > 0
    ).length;

    return {
      overview: null,
      subscriptions: subscriptions.length,
      categories: categoryCount || Object.keys(categories?.stats || {}).length - 1,
      senders: senders.length,
      'inbox-cleanup': null
    };
  };

  const counts = getCounts();

  return (
    <aside className={`dashboard-sidebar ${collapsed ? 'collapsed' : ''}`}>
      <nav className="sidebar-nav">
        {SIDEBAR_ITEMS.map((item) => (
          <button
            key={item.id}
            className={`sidebar-item ${activeSection === item.id ? 'active' : ''}`}
            onClick={() => onSectionChange(item.id)}
            title={collapsed ? item.label : undefined}
          >
            <span className="sidebar-icon">{item.icon}</span>
            {!collapsed && (
              <>
                <span className="sidebar-label">{item.label}</span>
                {counts[item.id] !== null && counts[item.id] > 0 && (
                  <span className="sidebar-badge">{counts[item.id]}</span>
                )}
              </>
            )}
            {collapsed && counts[item.id] !== null && counts[item.id] > 0 && (
              <span className="sidebar-badge-collapsed">{counts[item.id]}</span>
            )}
          </button>
        ))}
      </nav>
    </aside>
  );
}

export { SIDEBAR_ITEMS };

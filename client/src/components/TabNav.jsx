import { useEffect } from 'react';

const TABS = [
  { id: 'dashboard', label: 'Dashboard', icon: '📊' },
  { id: 'subscriptions', label: 'Subscriptions', icon: '📬' },
  { id: 'categories', label: 'Categories', icon: '🏷️' },
  { id: 'senders', label: 'Sender Audit', icon: '👤' },
  { id: 'inbox-zero', label: 'Inbox Zero', icon: '✨' }
];

export function TabNav({ activeTab, onTabChange }) {
  // Update URL hash when tab changes
  useEffect(() => {
    if (activeTab) {
      window.location.hash = activeTab;
    }
  }, [activeTab]);

  // Listen for browser back/forward navigation
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '');
      if (hash && TABS.find(t => t.id === hash) && hash !== activeTab) {
        onTabChange(hash);
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [activeTab, onTabChange]);

  return (
    <nav className="tab-nav">
      {TABS.map((tab) => (
        <button
          key={tab.id}
          className={`tab-nav-item ${activeTab === tab.id ? 'active' : ''}`}
          onClick={() => onTabChange(tab.id)}
          aria-selected={activeTab === tab.id}
          role="tab"
        >
          <span className="tab-icon">{tab.icon}</span>
          <span className="tab-label">{tab.label}</span>
        </button>
      ))}
    </nav>
  );
}

export { TABS };

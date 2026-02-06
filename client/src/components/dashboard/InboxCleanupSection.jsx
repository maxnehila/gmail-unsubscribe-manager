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

const QUICK_ACTIONS = [
  {
    id: 'never-read',
    icon: '👁️',
    title: 'Never Read Emails',
    description: 'Delete emails you never opened',
    color: '#f97316'
  },
  {
    id: 'old-promotions',
    icon: '🏷️',
    title: 'Old Promotions',
    description: 'Remove promotional emails older than 30 days',
    color: '#ef4444'
  },
  {
    id: 'old-notifications',
    icon: '🔔',
    title: 'Old Notifications',
    description: 'Clean up notification emails older than 30 days',
    color: '#8b5cf6'
  },
  {
    id: 'large-emails',
    icon: '💾',
    title: 'Large Emails',
    description: 'Find and review emails over 5MB',
    color: '#3b82f6'
  }
];

export function InboxCleanupSection({ onAction }) {
  const { hasScanData, getSenders, getCategories } = useScan();
  const [selectedAction, setSelectedAction] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const cleanupStats = useMemo(() => {
    if (!hasScanData) {
      return {
        neverRead: { count: 0, size: 0 },
        oldPromotions: { count: 0, size: 0 },
        oldNotifications: { count: 0, size: 0 },
        largeEmails: { count: 0, size: 0 }
      };
    }

    const senders = getSenders();
    const categories = getCategories();

    // Calculate never-read stats
    const neverReadSenders = senders.filter(s => s.readRate === 0);
    const neverReadCount = neverReadSenders.reduce((sum, s) => sum + s.totalEmails, 0);
    const neverReadSize = neverReadSenders.reduce((sum, s) => sum + (s.totalSize || 0), 0);

    // Promotional stats from categories
    const promoStats = categories?.stats?.promotional || { count: 0, sizeBytes: 0 };

    // Notification stats from categories
    const notifStats = categories?.stats?.notifications || { count: 0, sizeBytes: 0 };

    return {
      neverRead: { count: neverReadCount, size: neverReadSize },
      oldPromotions: { count: promoStats.count, size: promoStats.sizeBytes },
      oldNotifications: { count: notifStats.count, size: notifStats.sizeBytes },
      largeEmails: { count: 0, size: 0 } // TODO: Calculate from scan data
    };
  }, [hasScanData, getSenders, getCategories]);

  const handleQuickAction = async (actionId) => {
    setSelectedAction(actionId);
    setIsProcessing(true);

    try {
      // TODO: Implement actual cleanup actions
      console.log('Executing cleanup action:', actionId);
      await new Promise(resolve => setTimeout(resolve, 1000)); // Simulate

      onAction?.({
        type: actionId,
        description: `Cleaned up ${actionId.replace('-', ' ')}`,
        success: true
      });
    } catch (error) {
      console.error('Cleanup action failed:', error);
    } finally {
      setIsProcessing(false);
      setSelectedAction(null);
    }
  };

  const getActionStats = (actionId) => {
    switch (actionId) {
      case 'never-read':
        return cleanupStats.neverRead;
      case 'old-promotions':
        return cleanupStats.oldPromotions;
      case 'old-notifications':
        return cleanupStats.oldNotifications;
      case 'large-emails':
        return cleanupStats.largeEmails;
      default:
        return { count: 0, size: 0 };
    }
  };

  if (!hasScanData) {
    return (
      <div className="section-empty">
        <h3>Run a Scan First</h3>
        <p>Scan your inbox from the overview to enable cleanup actions.</p>
      </div>
    );
  }

  return (
    <div className="inbox-cleanup-section">
      <div className="cleanup-header">
        <h3>Quick Cleanup Actions</h3>
        <p>One-click actions to clean up your inbox</p>
      </div>

      <div className="quick-actions-grid">
        {QUICK_ACTIONS.map((action) => {
          const stats = getActionStats(action.id);
          const isActive = selectedAction === action.id;

          return (
            <div
              key={action.id}
              className={`quick-action-card ${isActive ? 'active' : ''}`}
              style={{ borderLeftColor: action.color }}
            >
              <div className="action-icon" style={{ backgroundColor: action.color }}>
                {action.icon}
              </div>

              <div className="action-content">
                <h4>{action.title}</h4>
                <p>{action.description}</p>

                {stats.count > 0 && (
                  <div className="action-stats">
                    <span>{formatNumber(stats.count)} emails</span>
                    {stats.size > 0 && <span>{formatBytes(stats.size)}</span>}
                  </div>
                )}
              </div>

              <button
                className="btn btn-primary"
                onClick={() => handleQuickAction(action.id)}
                disabled={isProcessing || stats.count === 0}
              >
                {isProcessing && isActive ? 'Processing...' : 'Clean Up'}
              </button>
            </div>
          );
        })}
      </div>

      <div className="custom-cleanup">
        <h3>Custom Cleanup</h3>
        <p>Build your own cleanup rules with advanced filters.</p>

        <div className="custom-options">
          <div className="option-group">
            <label>Time Range</label>
            <select className="filter-select">
              <option value="30days">Older than 30 days</option>
              <option value="90days">Older than 90 days</option>
              <option value="6months">Older than 6 months</option>
              <option value="1year">Older than 1 year</option>
            </select>
          </div>

          <div className="option-group">
            <label>Read Status</label>
            <select className="filter-select">
              <option value="all">All emails</option>
              <option value="unread">Unread only</option>
              <option value="read">Read only</option>
            </select>
          </div>

          <div className="option-group">
            <label>Category</label>
            <select className="filter-select">
              <option value="all">All categories</option>
              <option value="promotional">Promotional</option>
              <option value="notifications">Notifications</option>
              <option value="social">Social</option>
              <option value="other">Other</option>
            </select>
          </div>

          <button className="btn btn-outline">
            Preview Cleanup
          </button>
        </div>
      </div>
    </div>
  );
}

import { useState, useMemo } from 'react';
import { useScan } from '../../context/ScanContext';

function formatNumber(num) {
  if (!num) return '0';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
  return num.toLocaleString();
}

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

export function RecommendationCard({ onAction, onNavigate }) {
  const { getSubscriptions, getSenders, hasScanData } = useScan();
  const [currentIndex, setCurrentIndex] = useState(0);

  const recommendations = useMemo(() => {
    if (!hasScanData) return [];

    const subscriptions = getSubscriptions();
    const senders = getSenders();
    const recs = [];

    // Senders with zero reply rate
    const neverReplied = senders.filter(s => s.replyRate === 0 && s.totalEmails >= 3);
    if (neverReplied.length > 0) {
      const totalEmails = neverReplied.reduce((sum, s) => sum + s.totalEmails, 0);
      const totalSize = neverReplied.reduce((sum, s) => sum + (s.totalSize || 0), 0);
      recs.push({
        id: 'never-replied',
        icon: '📭',
        title: `${neverReplied.length} senders you never reply to`,
        subtitle: `${formatNumber(totalEmails)} emails - ${formatBytes(totalSize)}`,
        action: 'Review',
        actionType: 'navigate',
        target: 'senders',
        filter: 'neverReplied',
        color: '#ef4444'
      });
    }

    // Senders with zero read rate
    const neverRead = senders.filter(s => s.readRate === 0 && s.totalEmails >= 5);
    if (neverRead.length > 0) {
      const totalEmails = neverRead.reduce((sum, s) => sum + s.totalEmails, 0);
      recs.push({
        id: 'never-read',
        icon: '👁️',
        title: `${neverRead.length} senders you never read`,
        subtitle: `${formatNumber(totalEmails)} unread emails`,
        action: 'Clean Up',
        actionType: 'navigate',
        target: 'senders',
        filter: 'neverRead',
        color: '#f97316'
      });
    }

    // Inactive senders (no email in 6+ months)
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
    const inactive = senders.filter(s => {
      if (!s.lastEmailDate) return false;
      return new Date(s.lastEmailDate) < sixMonthsAgo;
    });
    if (inactive.length > 0) {
      const totalEmails = inactive.reduce((sum, s) => sum + s.totalEmails, 0);
      recs.push({
        id: 'inactive',
        icon: '💤',
        title: `${inactive.length} inactive senders`,
        subtitle: `No emails in 6+ months - ${formatNumber(totalEmails)} old emails`,
        action: 'Review',
        actionType: 'navigate',
        target: 'senders',
        filter: 'inactive',
        color: '#6b7280'
      });
    }

    // High volume senders (50+ emails)
    const highVolume = senders.filter(s => s.totalEmails >= 50);
    if (highVolume.length > 0) {
      const totalEmails = highVolume.reduce((sum, s) => sum + s.totalEmails, 0);
      const totalSize = highVolume.reduce((sum, s) => sum + (s.totalSize || 0), 0);
      recs.push({
        id: 'high-volume',
        icon: '📧',
        title: `${highVolume.length} high-volume senders`,
        subtitle: `${formatNumber(totalEmails)} emails - ${formatBytes(totalSize)}`,
        action: 'Manage',
        actionType: 'navigate',
        target: 'senders',
        filter: 'highVolume',
        color: '#3b82f6'
      });
    }

    // Promotional emails
    const promotionalSubs = subscriptions.filter(s =>
      s.category === 'promotional' || s.category === 'marketing'
    );
    if (promotionalSubs.length > 0) {
      const totalEmails = promotionalSubs.reduce((sum, s) => sum + s.emailCount, 0);
      recs.push({
        id: 'promotional',
        icon: '🏷️',
        title: `${promotionalSubs.length} promotional subscriptions`,
        subtitle: `${formatNumber(totalEmails)} marketing emails`,
        action: 'Unsubscribe',
        actionType: 'navigate',
        target: 'subscriptions',
        filter: 'promotional',
        color: '#8b5cf6'
      });
    }

    return recs;
  }, [hasScanData, getSubscriptions, getSenders]);

  if (recommendations.length === 0) {
    return null;
  }

  const current = recommendations[currentIndex];

  const handlePrev = () => {
    setCurrentIndex((prev) =>
      prev === 0 ? recommendations.length - 1 : prev - 1
    );
  };

  const handleNext = () => {
    setCurrentIndex((prev) =>
      prev === recommendations.length - 1 ? 0 : prev + 1
    );
  };

  const handleAction = () => {
    if (current.actionType === 'navigate') {
      onNavigate(current.target, current.filter);
    } else if (onAction) {
      onAction(current);
    }
  };

  return (
    <div className="recommendation-card" style={{ borderLeftColor: current.color }}>
      <div className="recommendation-content">
        <div className="recommendation-icon">{current.icon}</div>
        <div className="recommendation-text">
          <div className="recommendation-title">{current.title}</div>
          <div className="recommendation-subtitle">{current.subtitle}</div>
        </div>
      </div>

      <div className="recommendation-actions">
        <button
          className="btn btn-primary btn-small"
          onClick={handleAction}
        >
          {current.action}
        </button>
      </div>

      {recommendations.length > 1 && (
        <div className="recommendation-nav">
          <button
            className="nav-arrow"
            onClick={handlePrev}
            aria-label="Previous recommendation"
          >
            ‹
          </button>
          <span className="nav-indicator">
            {currentIndex + 1} / {recommendations.length}
          </span>
          <button
            className="nav-arrow"
            onClick={handleNext}
            aria-label="Next recommendation"
          >
            ›
          </button>
        </div>
      )}
    </div>
  );
}

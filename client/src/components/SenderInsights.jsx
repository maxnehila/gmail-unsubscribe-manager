import { useState, useEffect } from 'react';
import { api } from '../services/api';

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

export function SenderInsights({ onFilterClick }) {
  const [insights, setInsights] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadInsights();
  }, []);

  const loadInsights = async () => {
    try {
      const data = await api.getSenderInsights();
      setInsights(data);
    } catch (err) {
      console.error('Failed to load insights:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="sender-insights loading">Loading insights...</div>;
  }

  if (!insights || insights.total.senderCount === 0) {
    return null;
  }

  const insightItems = [
    {
      filter: 'neverReplied',
      icon: '📭',
      label: 'Senders you never replied to',
      data: insights.neverReplied,
      color: '#ef4444'
    },
    {
      filter: 'neverRead',
      icon: '👁️',
      label: 'Senders with 0% read rate',
      data: insights.neverRead,
      color: '#f97316'
    },
    {
      filter: 'inactive',
      icon: '💤',
      label: 'Inactive senders (6+ months)',
      data: insights.inactive,
      color: '#6b7280'
    },
    {
      filter: 'lowEngagement',
      icon: '📉',
      label: 'Low engagement senders',
      data: insights.lowEngagement,
      color: '#8b5cf6'
    },
    {
      filter: 'highVolume',
      icon: '📧',
      label: 'High volume senders (50+)',
      data: insights.highVolume,
      color: '#3b82f6'
    }
  ];

  return (
    <div className="sender-insights">
      <h4>Insights</h4>
      <div className="insights-grid">
        {insightItems.map((item) => (
          item.data.count > 0 && (
            <div
              key={item.filter}
              className="insight-card"
              onClick={() => onFilterClick(item.filter)}
              style={{ borderLeftColor: item.color }}
            >
              <div className="insight-icon">{item.icon}</div>
              <div className="insight-content">
                <div className="insight-count">
                  {item.data.count} senders
                </div>
                <div className="insight-label">{item.label}</div>
                <div className="insight-meta">
                  {item.data.emailCount.toLocaleString()} emails • {formatBytes(item.data.sizeBytes)}
                </div>
              </div>
            </div>
          )
        ))}
      </div>
      <div className="insights-total">
        <span>Total: {insights.total.senderCount} senders</span>
        <span>{insights.total.emailCount.toLocaleString()} emails</span>
        <span>{formatBytes(insights.total.sizeBytes)}</span>
      </div>
    </div>
  );
}

import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { CategoryDetail } from './CategoryDetail';

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

export function CategoriesTab({ onNavigate }) {
  const [stats, setStats] = useState(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [timeRange, setTimeRange] = useState('all');
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadStats = async () => {
      try {
        const data = await api.getCategoryStats();
        setStats(data);
      } catch (err) {
        console.error('Failed to load stats:', err);
      }
    };
    loadStats();
  }, []);

  const loadStats = async () => {
    try {
      const data = await api.getCategoryStats();
      setStats(data);
    } catch (err) {
      console.error('Failed to load stats:', err);
    }
  };

  const startScan = async () => {
    setIsScanning(true);
    setError(null);
    setScanProgress({ status: 'starting', message: 'Initializing...' });

    try {
      await api.startCategoryScan(timeRange);

      const pollProgress = async () => {
        try {
          const progress = await api.getCategoryScanProgress();
          setScanProgress(progress);

          if (progress.status === 'complete') {
            setIsScanning(false);
            await loadStats();
          } else if (progress.status === 'error') {
            setIsScanning(false);
            setError(progress.message);
          } else if (progress.status === 'cancelled') {
            setIsScanning(false);
          } else {
            setTimeout(pollProgress, 1000);
          }
        } catch (err) {
          console.error('Progress poll error:', err);
          setIsScanning(false);
          setError('Lost connection to server');
        }
      };

      pollProgress();
    } catch (err) {
      console.error('Scan start failed:', err);
      setIsScanning(false);
      setError(err.message);
    }
  };

  const handleCategoryAction = async () => {
    await loadStats();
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

  if (isScanning) {
    return (
      <div className="categories-scanning">
        <h3>Scanning Emails by Category</h3>
        <p>{scanProgress?.message || 'Starting...'}</p>
        <div className="progress-bar">
          <div
            className="progress-fill"
            style={{
              width: scanProgress?.total
                ? `${(scanProgress.processed / scanProgress.total) * 100}%`
                : '0%'
            }}
          />
        </div>
        <div className="progress-stats">
          <span>{scanProgress?.processed?.toLocaleString() || 0} processed</span>
          {scanProgress?.total > 0 && (
            <span>~{scanProgress.total.toLocaleString()} total</span>
          )}
        </div>
        <button
          onClick={() => api.cancelCategoryScan()}
          className="btn btn-secondary"
        >
          Cancel
        </button>
      </div>
    );
  }

  const hasData = stats && stats.total && stats.total.count > 0;

  if (!hasData) {
    return (
      <div className="categories-empty">
        <h3>Smart Categories</h3>
        <p>Scan your emails to automatically categorize them.</p>
        {error && <p className="error-message">{error}</p>}
        <div className="time-range-select">
          <label>Time range:</label>
          <select value={timeRange} onChange={(e) => setTimeRange(e.target.value)}>
            <option value="30days">Last 30 days</option>
            <option value="6months">Last 6 months</option>
            <option value="1year">Last year</option>
            <option value="all">All time</option>
          </select>
        </div>
        <button onClick={startScan} className="btn btn-primary btn-large">
          Start Category Scan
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
        <button onClick={startScan} className="btn btn-secondary">
          Rescan
        </button>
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

import { useState, useMemo } from 'react';
import { useGmailAuth } from './hooks/useGmailAuth';
import { useSubscriptions } from './hooks/useSubscriptions';
import { Header } from './components/Header';
import { ConnectGmail } from './components/ConnectGmail';
import { ScanProgress } from './components/ScanProgress';
import { StatsOverview } from './components/StatsOverview';
import { SubscriptionTable } from './components/SubscriptionTable';
import { BulkActionsBar } from './components/BulkActionsBar';
import { ConfirmationModal } from './components/ConfirmationModal';
import { SummaryScreen } from './components/SummaryScreen';
import { CategoriesTab } from './components/CategoriesTab';
import { SenderAuditTab } from './components/SenderAuditTab';
import './App.css';

function App() {
  const { isAuthenticated, email, loading, connect, disconnect } = useGmailAuth();
  const {
    subscriptions,
    scanProgress,
    isScanning,
    scanError,
    hasScanned,
    selected,
    stats,
    undoAvailable,
    startScan,
    cancelScan,
    resetScan,
    toggleSelect,
    selectAll,
    selectNone,
    invertSelection,
    keepSelected,
    unsubscribeSelected,
    deleteSelected,
    undoDelete,
  } = useSubscriptions();

  const [timeRange, setTimeRange] = useState('all');
  const [showConfirmation, setShowConfirmation] = useState(null);
  const [actionResults, setActionResults] = useState(null);
  const [activeTab, setActiveTab] = useState('subscriptions');

  const selectedSenders = useMemo(() => {
    return subscriptions.filter((s) => selected.has(s.id));
  }, [subscriptions, selected]);

  const protectedSenders = useMemo(() => {
    return selectedSenders.filter((s) => s.isProtected);
  }, [selectedSenders]);

  const totalSelectedEmails = useMemo(() => {
    return selectedSenders.reduce((sum, s) => sum + s.emailCount, 0);
  }, [selectedSenders]);

  const handleConfirmAction = async () => {
    const action = showConfirmation;
    setShowConfirmation(null);

    if (action === 'unsubscribe') {
      const result = await unsubscribeSelected();
      if (result) {
        setActionResults({
          unsubscribed: result.results.filter((r) => r.success).length,
          manualRequired: result.results.filter((r) => r.method === 'manual').length,
          failed: result.results.filter((r) => !r.success && r.method !== 'manual').length,
        });
      }
    } else if (action === 'delete') {
      // First unsubscribe
      const unsubResult = await unsubscribeSelected();

      // Then delete
      const deleteResult = await deleteSelected();

      if (deleteResult) {
        const storageReclaimed = selectedSenders.reduce(
          (sum, s) => sum + s.storageSizeBytes,
          0
        );

        setActionResults({
          unsubscribed: unsubResult?.results.filter((r) => r.success).length || 0,
          manualRequired: unsubResult?.results.filter((r) => r.method === 'manual').length || 0,
          deleted: deleteResult.deleted,
          storageReclaimed,
        });
      }
    }
  };

  // Not authenticated
  if (!isAuthenticated) {
    return (
      <div className="app">
        <Header email={null} onDisconnect={disconnect} />
        <main className="main-content">
          <ConnectGmail onConnect={connect} loading={loading} />
        </main>
      </div>
    );
  }

  // Show summary screen
  if (actionResults) {
    return (
      <div className="app">
        <Header email={email} onDisconnect={disconnect} />
        <main className="main-content">
          <SummaryScreen results={actionResults} onDismiss={() => setActionResults(null)} />
        </main>
      </div>
    );
  }

  // Scanning in progress
  if (isScanning) {
    return (
      <div className="app">
        <Header email={email} onDisconnect={disconnect} />
        <main className="main-content">
          <ScanProgress progress={scanProgress} onCancel={cancelScan} />
        </main>
      </div>
    );
  }

  // No subscriptions yet - show scan options
  if (subscriptions.length === 0 && !hasScanned) {
    return (
      <div className="app">
        <Header email={email} onDisconnect={disconnect} />
        <main className="main-content">
          <div className="scan-options">
            <h2>Ready to Scan</h2>
            <p>Choose a time range to scan:</p>
            <div className="time-range-options">
              <label>
                <input
                  type="radio"
                  name="timeRange"
                  value="30days"
                  checked={timeRange === '30days'}
                  onChange={(e) => setTimeRange(e.target.value)}
                />
                Last 30 days
              </label>
              <label>
                <input
                  type="radio"
                  name="timeRange"
                  value="6months"
                  checked={timeRange === '6months'}
                  onChange={(e) => setTimeRange(e.target.value)}
                />
                Last 6 months
              </label>
              <label>
                <input
                  type="radio"
                  name="timeRange"
                  value="1year"
                  checked={timeRange === '1year'}
                  onChange={(e) => setTimeRange(e.target.value)}
                />
                Last year
              </label>
              <label>
                <input
                  type="radio"
                  name="timeRange"
                  value="all"
                  checked={timeRange === 'all'}
                  onChange={(e) => setTimeRange(e.target.value)}
                />
                All time
              </label>
            </div>
            <button onClick={() => startScan(timeRange)} className="btn btn-primary btn-large">
              Start Scan
            </button>
          </div>
        </main>
      </div>
    );
  }

  // Scan completed but no subscriptions found or error occurred
  if (subscriptions.length === 0 && hasScanned) {
    return (
      <div className="app">
        <Header email={email} onDisconnect={disconnect} />
        <main className="main-content">
          <div className="scan-options">
            {scanError ? (
              <>
                <h2>Scan Error</h2>
                <p className="error-message">{scanError}</p>
                <p>You can try scanning a smaller time range or try again later.</p>
              </>
            ) : (
              <>
                <h2>No Subscriptions Found</h2>
                <p>No subscription emails were detected. Try a different time range.</p>
              </>
            )}
            <div className="time-range-options">
              <label>
                <input
                  type="radio"
                  name="timeRange"
                  value="30days"
                  checked={timeRange === '30days'}
                  onChange={(e) => setTimeRange(e.target.value)}
                />
                Last 30 days
              </label>
              <label>
                <input
                  type="radio"
                  name="timeRange"
                  value="6months"
                  checked={timeRange === '6months'}
                  onChange={(e) => setTimeRange(e.target.value)}
                />
                Last 6 months
              </label>
              <label>
                <input
                  type="radio"
                  name="timeRange"
                  value="1year"
                  checked={timeRange === '1year'}
                  onChange={(e) => setTimeRange(e.target.value)}
                />
                Last year
              </label>
              <label>
                <input
                  type="radio"
                  name="timeRange"
                  value="all"
                  checked={timeRange === 'all'}
                  onChange={(e) => setTimeRange(e.target.value)}
                />
                All time
              </label>
            </div>
            <button onClick={() => { resetScan(); startScan(timeRange); }} className="btn btn-primary btn-large">
              Try Again
            </button>
          </div>
        </main>
      </div>
    );
  }

  // Main view with subscriptions
  return (
    <div className="app">
      <Header email={email} onDisconnect={disconnect} />
      <main className="main-content">
        {/* Main Navigation Tabs */}
        <div className="main-tabs">
          <button
            className={`main-tab ${activeTab === 'subscriptions' ? 'active' : ''}`}
            onClick={() => setActiveTab('subscriptions')}
          >
            Subscriptions
          </button>
          <button
            className={`main-tab ${activeTab === 'categories' ? 'active' : ''}`}
            onClick={() => setActiveTab('categories')}
          >
            Smart Categories
          </button>
          <button
            className={`main-tab ${activeTab === 'senders' ? 'active' : ''}`}
            onClick={() => setActiveTab('senders')}
          >
            Sender Audit
          </button>
        </div>

        {activeTab === 'subscriptions' && (
          <>
            <div className="top-actions">
              <StatsOverview stats={stats} />
              <button onClick={resetScan} className="btn btn-secondary">
                New Scan
              </button>
            </div>

            <SubscriptionTable
              subscriptions={subscriptions}
              selected={selected}
              onToggleSelect={toggleSelect}
              onSelectAll={selectAll}
              onSelectNone={selectNone}
              onInvertSelection={invertSelection}
            />

            <BulkActionsBar
              selectedCount={selected.size}
              totalEmails={totalSelectedEmails}
              hasProtected={protectedSenders.length > 0}
              onKeep={keepSelected}
              onShowConfirmation={setShowConfirmation}
            />
          </>
        )}

        {activeTab === 'categories' && <CategoriesTab />}

        {activeTab === 'senders' && <SenderAuditTab />}

        {undoAvailable && (
          <div className="undo-toast">
            Emails moved to trash.
            <button onClick={undoDelete} className="btn btn-small">
              Undo
            </button>
          </div>
        )}

        {showConfirmation && (
          <ConfirmationModal
            action={showConfirmation}
            selectedSenders={selectedSenders}
            totalEmails={totalSelectedEmails}
            protectedSenders={protectedSenders}
            onConfirm={handleConfirmAction}
            onCancel={() => setShowConfirmation(null)}
          />
        )}
      </main>
    </div>
  );
}

export default App;

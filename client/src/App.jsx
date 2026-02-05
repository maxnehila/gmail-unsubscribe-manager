import { useState, useMemo, useCallback, useEffect } from 'react';
import { useGmailAuth } from './hooks/useGmailAuth';
import { ScanProvider, useScan } from './context/ScanContext';
import { persistence } from './services/persistence';
import { Header } from './components/Header';
import { ConnectGmail } from './components/ConnectGmail';
import { SubscriptionTable } from './components/SubscriptionTable';
import { BulkActionsBar } from './components/BulkActionsBar';
import { ConfirmationModal } from './components/ConfirmationModal';
import { SummaryScreen } from './components/SummaryScreen';
import { CategoriesTab } from './components/CategoriesTab';
import { SenderAuditTab } from './components/SenderAuditTab';
import { InboxZeroTab } from './components/InboxZeroTab';
import { TabNav } from './components/TabNav';
import { DashboardTab } from './components/DashboardTab';
import { StatsOverview } from './components/StatsOverview';
import { api } from './services/api';
import './App.css';

function AppContent() {
  const { isAuthenticated, email, loading, connect, disconnect } = useGmailAuth();
  const {
    getSubscriptions,
    hasScanData,
    isLoading: scanLoading,
    recordCleanup,
    updateSubscriptions
  } = useScan();

  const [showConfirmation, setShowConfirmation] = useState(null);
  const [actionResults, setActionResults] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [undoAvailable, setUndoAvailable] = useState(false);
  const [undoData, setUndoData] = useState(null);

  // Initialize activeTab from URL hash or default to 'dashboard'
  const [activeTab, setActiveTab] = useState(() => {
    const hash = window.location.hash.replace('#', '');
    return hash || 'dashboard';
  });

  // Get subscriptions from scan data
  const subscriptions = getSubscriptions();

  // Handle navigation with context
  const handleNavigate = useCallback((tab) => {
    setActiveTab(tab);
    window.location.hash = tab;
  }, []);

  // Handle browser back/forward
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '');
      if (hash) {
        setActiveTab(hash);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Selection management
  const toggleSelect = useCallback((id) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    setSelected(new Set(subscriptions.map(s => s.id)));
  }, [subscriptions]);

  const selectNone = useCallback(() => {
    setSelected(new Set());
  }, []);

  const invertSelection = useCallback(() => {
    const allIds = new Set(subscriptions.map(s => s.id));
    const inverted = new Set();
    allIds.forEach(id => {
      if (!selected.has(id)) {
        inverted.add(id);
      }
    });
    setSelected(inverted);
  }, [subscriptions, selected]);

  const selectedSenders = useMemo(() => {
    return subscriptions.filter((s) => selected.has(s.id));
  }, [subscriptions, selected]);

  const protectedSenders = useMemo(() => {
    return selectedSenders.filter((s) => s.isProtected);
  }, [selectedSenders]);

  const totalSelectedEmails = useMemo(() => {
    return selectedSenders.reduce((sum, s) => sum + s.emailCount, 0);
  }, [selectedSenders]);

  const stats = useMemo(() => {
    const totalEmails = subscriptions.reduce((sum, s) => sum + s.emailCount, 0);
    const totalStorage = subscriptions.reduce((sum, s) => sum + s.storageSizeBytes, 0);
    return {
      subscriptionCount: subscriptions.length,
      totalEmails,
      uniqueSenders: subscriptions.length,
      storageUsed: totalStorage
    };
  }, [subscriptions]);

  // Actions
  const keepSelected = useCallback(async () => {
    const senderIds = Array.from(selected);
    try {
      await api.keepSenders(senderIds);
      // Update local state
      const updated = subscriptions.map(s =>
        selected.has(s.id) ? { ...s, status: 'keep', isProtected: true } : s
      );
      updateSubscriptions(updated);
      setSelected(new Set());
    } catch (error) {
      console.error('Keep failed:', error);
    }
  }, [selected, subscriptions, updateSubscriptions]);

  const unsubscribeSelected = useCallback(async () => {
    const senderIds = Array.from(selected);
    try {
      const result = await api.unsubscribe(senderIds);
      // Update local state
      const updated = subscriptions.map(s =>
        selected.has(s.id) ? { ...s, status: 'unsubscribed' } : s
      );
      updateSubscriptions(updated);

      // Record cleanup action
      const successCount = result.results?.filter(r => r.success).length || 0;
      if (successCount > 0) {
        recordCleanup({
          type: 'unsubscribe',
          description: `Unsubscribed from ${successCount} sender(s)`,
          unsubscribed: successCount
        });
      }

      return result;
    } catch (error) {
      console.error('Unsubscribe failed:', error);
      return null;
    }
  }, [selected, subscriptions, updateSubscriptions, recordCleanup]);

  const deleteSelected = useCallback(async () => {
    const senderIds = Array.from(selected);
    try {
      const result = await api.deleteEmails(senderIds);

      // Store undo data
      setUndoData({
        senderIds,
        deletedCount: result.deleted
      });
      setUndoAvailable(true);

      // Update local state
      const updated = subscriptions.map(s =>
        selected.has(s.id) ? { ...s, status: 'deleted' } : s
      );
      updateSubscriptions(updated);
      setSelected(new Set());

      // Record cleanup action
      const storageReclaimed = selectedSenders.reduce((sum, s) => sum + s.storageSizeBytes, 0);
      recordCleanup({
        type: 'delete',
        description: `Deleted ${result.deleted} emails from ${senderIds.length} sender(s)`,
        emailsDeleted: result.deleted,
        storageReclaimed
      });

      // Undo expires after 30 seconds
      setTimeout(() => {
        setUndoAvailable(false);
        setUndoData(null);
      }, 30000);

      return result;
    } catch (error) {
      console.error('Delete failed:', error);
      return null;
    }
  }, [selected, subscriptions, selectedSenders, updateSubscriptions, recordCleanup]);

  const undoDelete = useCallback(async () => {
    if (!undoAvailable || !undoData) return;

    try {
      await api.restoreEmails();
      // Update local state
      const updated = subscriptions.map(s =>
        undoData.senderIds.includes(s.id) ? { ...s, status: 'none' } : s
      );
      updateSubscriptions(updated);
      setUndoAvailable(false);
      setUndoData(null);
    } catch (error) {
      console.error('Undo failed:', error);
    }
  }, [undoAvailable, undoData, subscriptions, updateSubscriptions]);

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

  // Handle disconnect with session end
  const handleDisconnect = useCallback(() => {
    persistence.endSession();
    disconnect();
  }, [disconnect]);

  // Not authenticated
  if (!isAuthenticated) {
    return (
      <div className="app">
        <Header email={null} onDisconnect={handleDisconnect} />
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
        <Header email={email} onDisconnect={handleDisconnect} />
        <main className="main-content">
          <SummaryScreen results={actionResults} onDismiss={() => setActionResults(null)} />
        </main>
      </div>
    );
  }

  // Loading state
  if (scanLoading) {
    return (
      <div className="app">
        <Header email={email} onDisconnect={handleDisconnect} />
        <main className="main-content">
          <div className="loading-state">
            <h3>Loading...</h3>
          </div>
        </main>
      </div>
    );
  }

  // Main view
  return (
    <div className="app">
      <Header email={email} onDisconnect={handleDisconnect} />
      <main className="main-content">
        {/* Main Navigation Tabs */}
        <TabNav activeTab={activeTab} onTabChange={handleNavigate} />

        {activeTab === 'dashboard' && (
          <DashboardTab onNavigate={handleNavigate} />
        )}

        {activeTab === 'subscriptions' && (
          <>
            {hasScanData && subscriptions.length > 0 ? (
              <>
                <div className="top-actions">
                  <StatsOverview stats={stats} />
                </div>

                <SubscriptionTable
                  subscriptions={subscriptions}
                  selected={selected}
                  onToggleSelect={toggleSelect}
                  onSelectAll={selectAll}
                  onSelectNone={selectNone}
                  onInvertSelection={invertSelection}
                  onNavigate={handleNavigate}
                />

                <BulkActionsBar
                  selectedCount={selected.size}
                  totalEmails={totalSelectedEmails}
                  hasProtected={protectedSenders.length > 0}
                  onKeep={keepSelected}
                  onShowConfirmation={setShowConfirmation}
                />
              </>
            ) : (
              <div className="no-data-message">
                <h3>No Subscription Data</h3>
                <p>Run a scan from the Dashboard to see your subscriptions.</p>
                <button
                  className="btn btn-primary"
                  onClick={() => handleNavigate('dashboard')}
                >
                  Go to Dashboard
                </button>
              </div>
            )}
          </>
        )}

        {activeTab === 'categories' && <CategoriesTab onNavigate={handleNavigate} />}

        {activeTab === 'senders' && <SenderAuditTab onNavigate={handleNavigate} />}

        {activeTab === 'inbox-zero' && <InboxZeroTab onNavigate={handleNavigate} />}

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

function App() {
  return (
    <ScanProvider>
      <AppContent />
    </ScanProvider>
  );
}

export default App;

import { useState, useCallback, useEffect } from 'react';
import { useScan } from '../../context/ScanContext';
import { Sidebar, SIDEBAR_ITEMS } from './Sidebar';
import { SummaryStats } from './SummaryStats';
import { RecommendationCard } from './RecommendationCard';
import { Breadcrumbs } from './Breadcrumbs';
import { FloatingActionButton } from './FloatingActionButton';
import { ActivityPanel } from './ActivityPanel';
import { OverviewSection } from './OverviewSection';
import { SubscriptionsSection } from './SubscriptionsSection';
import { SendersSection } from './SendersSection';
import { CategoriesSection } from './CategoriesSection';
import { InboxCleanupSection } from './InboxCleanupSection';
import { ScanProgressModal } from '../ScanProgressModal';
import { ConfirmationModal } from '../ConfirmationModal';
import { api } from '../../services/api';
import './Dashboard.css';

export function Dashboard() {
  const {
    hasScanData,
    getSubscriptions,
    recordCleanup,
    updateSubscriptions
  } = useScan();

  // Navigation state
  const [activeSection, setActiveSection] = useState('overview');
  const [sectionFilter, setSectionFilter] = useState(null);
  const [breadcrumbPath, setBreadcrumbPath] = useState([
    { id: 'overview', label: 'Dashboard' }
  ]);

  // Selection state (unified across sections)
  const [selected, setSelected] = useState(new Set());

  // UI state
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activityPanelOpen, setActivityPanelOpen] = useState(false);
  const [activityPinned, setActivityPinned] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(null);
  const [showScanModal, setShowScanModal] = useState(false);

  // Responsive sidebar
  useEffect(() => {
    const checkWidth = () => {
      setSidebarCollapsed(window.innerWidth < 768);
    };
    checkWidth();
    window.addEventListener('resize', checkWidth);
    return () => window.removeEventListener('resize', checkWidth);
  }, []);

  // Scan modal is shown when user triggers scan via OverviewSection startScan
  // or when isScanning state is detected as already running

  // Navigation
  const handleSectionChange = useCallback((sectionId, filter = null) => {
    setActiveSection(sectionId);
    setSectionFilter(filter);
    setSelected(new Set()); // Clear selection when changing sections

    // Update breadcrumbs
    const sectionItem = SIDEBAR_ITEMS.find((item) => item.id === sectionId);
    const newPath = [{ id: 'overview', label: 'Dashboard' }];

    if (sectionId !== 'overview') {
      newPath.push({ id: sectionId, label: sectionItem?.label || sectionId });
    }

    if (filter) {
      newPath.push({ id: `${sectionId}-${filter}`, label: filter, filter });
    }

    setBreadcrumbPath(newPath);
  }, []);

  const handleBreadcrumbNavigate = useCallback((id, filter) => {
    if (id === 'overview') {
      handleSectionChange('overview');
    } else {
      handleSectionChange(id, filter);
    }
  }, [handleSectionChange]);

  // Selection management
  const toggleSelect = useCallback((id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const selectAll = useCallback((ids) => {
    setSelected(new Set(ids));
  }, []);

  const selectNone = useCallback(() => {
    setSelected(new Set());
  }, []);

  // Actions
  const subscriptions = getSubscriptions();
  const selectedSenders = subscriptions.filter((s) => selected.has(s.id));
  const totalSelectedEmails = selectedSenders.reduce((sum, s) => sum + (s.emailCount || 0), 0);
  const protectedSenders = selectedSenders.filter((s) => s.isProtected);

  const handleKeep = useCallback(async () => {
    const senderIds = Array.from(selected);
    try {
      await api.keepSenders(senderIds);
      const updated = subscriptions.map((s) =>
        selected.has(s.id) ? { ...s, status: 'keep', isProtected: true } : s
      );
      updateSubscriptions(updated);
      setSelected(new Set());

      recordCleanup({
        type: 'keep',
        description: `Marked ${senderIds.length} sender(s) as protected`
      });
    } catch (error) {
      console.error('Keep failed:', error);
    }
  }, [selected, subscriptions, updateSubscriptions, recordCleanup]);

  const handleDelete = useCallback(async () => {
    const senderIds = Array.from(selected);
    try {
      const result = await api.deleteEmails(senderIds);
      const updated = subscriptions.map((s) =>
        selected.has(s.id) ? { ...s, status: 'deleted' } : s
      );
      updateSubscriptions(updated);
      setSelected(new Set());

      const storageReclaimed = selectedSenders.reduce((sum, s) => sum + (s.storageSizeBytes || 0), 0);
      recordCleanup({
        type: 'delete',
        description: `Deleted ${result.deleted} emails from ${senderIds.length} sender(s)`,
        emailsDeleted: result.deleted,
        storageReclaimed
      });
    } catch (error) {
      console.error('Delete failed:', error);
    }
  }, [selected, subscriptions, selectedSenders, updateSubscriptions, recordCleanup]);

  const handleUnsubscribe = useCallback(async () => {
    const senderIds = Array.from(selected);
    try {
      const result = await api.unsubscribe(senderIds);
      const updated = subscriptions.map((s) =>
        selected.has(s.id) ? { ...s, status: 'unsubscribed' } : s
      );
      updateSubscriptions(updated);

      const successCount = result.results?.filter((r) => r.success).length || 0;
      if (successCount > 0) {
        recordCleanup({
          type: 'unsubscribe',
          description: `Unsubscribed from ${successCount} sender(s)`,
          unsubscribed: successCount
        });
      }

      setSelected(new Set());
    } catch (error) {
      console.error('Unsubscribe failed:', error);
    }
  }, [selected, subscriptions, updateSubscriptions, recordCleanup]);

  const handleDeleteAndUnsubscribe = useCallback(() => {
    setShowConfirmation('delete');
  }, []);

  const handleConfirmAction = async () => {
    setShowConfirmation(null);
    await handleUnsubscribe();
    await handleDelete();
  };

  // Render section content
  const renderSection = () => {
    switch (activeSection) {
      case 'overview':
        return (
          <OverviewSection
            onNavigate={handleSectionChange}
            onStartScan={() => setShowScanModal(true)}
          />
        );
      case 'subscriptions':
        return (
          <SubscriptionsSection
            selected={selected}
            onToggleSelect={toggleSelect}
            onSelectAll={selectAll}
            onSelectNone={selectNone}
            filter={sectionFilter}
          />
        );
      case 'senders':
        return (
          <SendersSection
            selected={selected}
            onToggleSelect={toggleSelect}
            onSelectAll={selectAll}
            onSelectNone={selectNone}
            filter={sectionFilter}
          />
        );
      case 'categories':
        return (
          <CategoriesSection
            onCategorySelect={(cat) => handleSectionChange('categories', cat.id)}
          />
        );
      case 'inbox-cleanup':
        return <InboxCleanupSection onAction={recordCleanup} />;
      default:
        return <OverviewSection onNavigate={handleSectionChange} />;
    }
  };

  return (
    <div className={`dashboard-layout ${activityPanelOpen ? 'panel-open' : ''}`}>
      {/* Left Sidebar */}
      <Sidebar
        activeSection={activeSection}
        onSectionChange={handleSectionChange}
        collapsed={sidebarCollapsed}
      />

      {/* Main Content Area */}
      <main className="dashboard-main">
        {/* Header with breadcrumbs and history toggle */}
        <div className="dashboard-header">
          <Breadcrumbs path={breadcrumbPath} onNavigate={handleBreadcrumbNavigate} />

          <div className="header-actions">
            <button
              className="history-toggle"
              onClick={() => setActivityPanelOpen(!activityPanelOpen)}
              title="Activity History"
            >
              📋
            </button>
          </div>
        </div>

        {/* Summary Stats */}
        <SummaryStats />

        {/* Recommendation Card */}
        {hasScanData && activeSection === 'overview' && (
          <RecommendationCard onNavigate={handleSectionChange} />
        )}

        {/* Section Content */}
        <div className="dashboard-content">
          {renderSection()}
        </div>
      </main>

      {/* Activity Panel (Right) */}
      <ActivityPanel
        isOpen={activityPanelOpen}
        onClose={() => setActivityPanelOpen(false)}
        pinned={activityPinned}
        onPinToggle={() => setActivityPinned(!activityPinned)}
      />

      {/* Floating Action Button */}
      <FloatingActionButton
        selectedCount={selected.size}
        onKeep={handleKeep}
        onDelete={handleDelete}
        onUnsubscribe={handleUnsubscribe}
        onDeleteAndUnsubscribe={handleDeleteAndUnsubscribe}
        hasSubscriptions={activeSection === 'subscriptions'}
      />

      {/* Scan Progress Modal */}
      {showScanModal && (
        <ScanProgressModal
          isOpen={showScanModal}
          onClose={() => setShowScanModal(false)}
        />
      )}

      {/* Confirmation Modal */}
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
    </div>
  );
}

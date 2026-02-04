import { getGmailClient } from './gmail.js';

/**
 * Service for Dashboard statistics and activity tracking
 */
export class DashboardService {
  constructor(store) {
    this.store = store;
  }

  /**
   * Get lifetime statistics
   */
  getLifetimeStats() {
    const stats = this.store.dashboard?.lifetimeStats || {
      totalSendersUnsubscribed: 0,
      totalEmailsDeleted: 0,
      totalStorageReclaimed: 0,
      unsubscribeActions: [],
      deleteActions: []
    };

    // Calculate estimated monthly email reduction based on frequency analysis
    const estimatedMonthlyReduction = this.calculateMonthlyReduction(stats.unsubscribeActions);

    return {
      totalSendersUnsubscribed: stats.totalSendersUnsubscribed,
      totalEmailsDeleted: stats.totalEmailsDeleted,
      totalStorageReclaimed: stats.totalStorageReclaimed,
      estimatedMonthlyReduction
    };
  }

  /**
   * Calculate estimated monthly email reduction based on unsubscribed senders
   */
  calculateMonthlyReduction(unsubscribeActions) {
    if (!unsubscribeActions || unsubscribeActions.length === 0) return 0;

    // Estimate based on historical email frequency
    let totalMonthlyEmails = 0;
    for (const action of unsubscribeActions) {
      // Estimate: if sender sent X emails over Y days, monthly rate = (X/Y) * 30
      if (action.emailCount && action.daysSinceFirst) {
        const dailyRate = action.emailCount / Math.max(action.daysSinceFirst, 1);
        totalMonthlyEmails += dailyRate * 30;
      } else if (action.frequency) {
        // Use frequency if available
        const freqMap = { daily: 30, weekly: 4, monthly: 1, rarely: 0.5 };
        totalMonthlyEmails += freqMap[action.frequency] || 1;
      }
    }

    return Math.round(totalMonthlyEmails);
  }

  /**
   * Get session statistics
   */
  getSessionStats() {
    const session = this.store.dashboard?.sessionStats || {
      actionsCount: 0,
      emailsCleaned: 0,
      storageReclaimed: 0,
      startTime: Date.now()
    };

    return {
      actionsCount: session.actionsCount,
      emailsCleaned: session.emailsCleaned,
      storageReclaimed: session.storageReclaimed,
      sessionDuration: Date.now() - session.startTime
    };
  }

  /**
   * Get quick action cards data
   */
  async getQuickActions() {
    const quickActions = [];

    // Get notifications count from categories
    const categoryStats = this.store.categories?.stats || {};
    const notificationsCount = categoryStats.notifications?.count || 0;
    if (notificationsCount > 0) {
      quickActions.push({
        id: 'notifications',
        label: `Review ${notificationsCount} notifications`,
        count: notificationsCount,
        targetTab: 'categories',
        targetFilter: 'notifications',
        color: '#3b82f6'
      });
    }

    // Get senders needing attention (low engagement)
    const senders = this.store.senders?.list || [];
    const needsAttention = senders.filter(s => s.isLowEngagement || s.isInactive).length;
    if (needsAttention > 0) {
      quickActions.push({
        id: 'senders-attention',
        label: `${needsAttention} senders need attention`,
        count: needsAttention,
        targetTab: 'senders',
        targetFilter: 'lowEngagement',
        color: '#f59e0b'
      });
    }

    // Get emails older than 1 year
    const inboxStats = this.store.inbox?.stats || {};
    const oldEmails = inboxStats.olderThanYear || 0;
    if (oldEmails > 0) {
      quickActions.push({
        id: 'old-emails',
        label: `${oldEmails.toLocaleString()} emails older than 1yr`,
        count: oldEmails,
        targetTab: 'inbox-zero',
        targetAction: 'older-than-1yr',
        color: '#ef4444'
      });
    }

    // Get large attachments storage
    const quickActionStats = this.store.inbox?.quickActionStats || {};
    const largeAttachments = quickActionStats.largeAttachments?.count || 0;
    if (largeAttachments > 0) {
      // Estimate size: 10MB minimum per attachment
      const estimatedSize = largeAttachments * 10 * 1024 * 1024;
      quickActions.push({
        id: 'attachments',
        label: `${formatBytes(estimatedSize)} in large attachments`,
        count: largeAttachments,
        targetTab: 'inbox-zero',
        targetAction: 'large-attachments',
        color: '#8b5cf6'
      });
    }

    return quickActions;
  }

  /**
   * Get activity feed
   */
  getActivityFeed(limit = 20) {
    const activities = this.store.dashboard?.activities || [];

    // Filter out expired undo actions and add undo availability
    const now = Date.now();
    return activities
      .slice(0, limit)
      .map(activity => ({
        ...activity,
        canUndo: !!(activity.undoExpiresAt && activity.undoExpiresAt > now),
        undoTimeRemaining: activity.undoExpiresAt ? Math.max(0, activity.undoExpiresAt - now) : 0
      }));
  }

  /**
   * Record an activity
   */
  recordActivity(activity) {
    this.ensureDashboard();

    const newActivity = {
      id: `activity_${Date.now()}`,
      timestamp: Date.now(),
      ...activity
    };

    this.store.dashboard.activities.unshift(newActivity);

    // Keep only last 100 activities
    if (this.store.dashboard.activities.length > 100) {
      this.store.dashboard.activities = this.store.dashboard.activities.slice(0, 100);
    }

    // Update session stats
    this.store.dashboard.sessionStats.actionsCount++;
    if (activity.emailsAffected) {
      this.store.dashboard.sessionStats.emailsCleaned += activity.emailsAffected;
    }
    if (activity.storageReclaimed) {
      this.store.dashboard.sessionStats.storageReclaimed += activity.storageReclaimed;
    }

    // Update lifetime stats
    if (activity.type === 'unsubscribe') {
      this.store.dashboard.lifetimeStats.totalSendersUnsubscribed += activity.count || 1;
      if (activity.senderData) {
        this.store.dashboard.lifetimeStats.unsubscribeActions.push(activity.senderData);
      }
    }
    if (activity.type === 'delete' || activity.type === 'cleanup') {
      this.store.dashboard.lifetimeStats.totalEmailsDeleted += activity.emailsAffected || 0;
      this.store.dashboard.lifetimeStats.totalStorageReclaimed += activity.storageReclaimed || 0;
    }

    return newActivity;
  }

  /**
   * Ensure dashboard store is initialized
   */
  ensureDashboard() {
    if (!this.store.dashboard) {
      this.store.dashboard = {
        lifetimeStats: {
          totalSendersUnsubscribed: 0,
          totalEmailsDeleted: 0,
          totalStorageReclaimed: 0,
          unsubscribeActions: [],
          deleteActions: []
        },
        sessionStats: {
          actionsCount: 0,
          emailsCleaned: 0,
          storageReclaimed: 0,
          startTime: Date.now()
        },
        activities: []
      };
    }
    return this.store.dashboard;
  }

  /**
   * Reset session stats (called on new session/reconnect)
   */
  resetSessionStats() {
    this.ensureDashboard();
    this.store.dashboard.sessionStats = {
      actionsCount: 0,
      emailsCleaned: 0,
      storageReclaimed: 0,
      startTime: Date.now()
    };
  }
}

/**
 * Format bytes to human readable string
 */
export function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/**
 * Generate comprehensive CSV export data
 */
export function generateExportData(store) {
  const sections = [];

  // Section 1: Subscriptions
  const subs = store.subscriptions || [];
  if (subs.length > 0) {
    sections.push({
      title: 'Subscriptions',
      headers: ['Sender Email', 'Sender Name', 'Email Count', 'First Email', 'Last Email', 'Frequency', 'Storage (bytes)', 'Category', 'Unsubscribe Method', 'Status'],
      rows: subs.map(s => [
        s.senderEmail,
        s.senderName,
        s.emailCount,
        s.firstEmailDate,
        s.lastEmailDate,
        s.frequency,
        s.storageSizeBytes,
        s.category,
        s.unsubscribeMethod,
        s.status || 'active'
      ])
    });
  }

  // Section 2: All Senders with Stats
  const senders = store.senders?.list || [];
  if (senders.length > 0) {
    sections.push({
      title: 'All Senders',
      headers: ['Email', 'Name', 'Total Emails', 'Read Count', 'Reply Count', 'Reply Rate', 'Read Rate', 'Engagement Score', 'Total Size', 'Is Subscription', 'Is Inactive', 'First Email', 'Last Email'],
      rows: senders.map(s => [
        s.email,
        s.name,
        s.totalEmails,
        s.readCount,
        s.replyCount,
        (s.replyRate * 100).toFixed(1) + '%',
        (s.readRate * 100).toFixed(1) + '%',
        s.engagementScore,
        s.totalSize,
        s.isSubscription ? 'Yes' : 'No',
        s.isInactive ? 'Yes' : 'No',
        s.firstEmailDate,
        s.lastEmailDate
      ])
    });
  }

  // Section 3: Categories with Counts
  const categoryStats = store.categories?.stats || {};
  if (Object.keys(categoryStats).length > 0) {
    sections.push({
      title: 'Categories',
      headers: ['Category', 'Email Count', 'Unread Count', 'Total Size', 'Protected'],
      rows: Object.entries(categoryStats).map(([cat, data]) => [
        cat,
        data.count || 0,
        data.unread || 0,
        data.size || 0,
        data.isProtected ? 'Yes' : 'No'
      ])
    });
  }

  // Section 4: Cleanup History
  const activities = store.dashboard?.activities || [];
  if (activities.length > 0) {
    sections.push({
      title: 'Cleanup History',
      headers: ['Timestamp', 'Type', 'Description', 'Emails Affected', 'Storage Reclaimed'],
      rows: activities.map(a => [
        new Date(a.timestamp).toISOString(),
        a.type,
        a.description || '',
        a.emailsAffected || 0,
        a.storageReclaimed || 0
      ])
    });
  }

  // Section 5: Unsubscribe Statuses
  const unsubStatuses = store.unsubscribeStatuses;
  if (unsubStatuses && unsubStatuses.size > 0) {
    sections.push({
      title: 'Unsubscribe Statuses',
      headers: ['Sender ID', 'Status', 'Method', 'Timestamp'],
      rows: Array.from(unsubStatuses.entries()).map(([id, status]) => [
        id,
        status.status || 'unknown',
        status.method || '',
        status.timestamp ? new Date(status.timestamp).toISOString() : ''
      ])
    });
  }

  return sections;
}

/**
 * Convert export data to CSV string
 */
export function exportDataToCsv(sections) {
  const csvParts = [];

  for (const section of sections) {
    // Add section title
    csvParts.push(`\n### ${section.title} ###\n`);

    // Add headers
    csvParts.push(section.headers.map(h => `"${h}"`).join(','));

    // Add rows
    for (const row of section.rows) {
      csvParts.push(row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','));
    }

    csvParts.push(''); // Empty line between sections
  }

  return csvParts.join('\n');
}

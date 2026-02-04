import { getGmailClient } from './gmail.js';

/**
 * Service for Inbox Zero cleanup operations
 */
export class InboxZeroService {
  constructor(tokens, onProgress) {
    this.gmail = getGmailClient(tokens);
    this.onProgress = onProgress || (() => {});
    this.cancelled = false;
    this.cleanupHistory = [];
  }

  cancel() {
    this.cancelled = true;
  }

  async withRetry(fn, maxRetries = 5) {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error) {
        const isRateLimit = error.code === 429 ||
          error.message?.includes('Rate Limit') ||
          error.message?.includes('quota') ||
          error.code === 403;

        if (isRateLimit && attempt < maxRetries - 1) {
          const delay = Math.pow(2, attempt) * 1000 + Math.random() * 1000;
          await new Promise(resolve => setTimeout(resolve, delay));
        } else {
          throw error;
        }
      }
    }
  }

  /**
   * Get inbox statistics
   */
  async getInboxStats() {
    const oneYearAgo = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
    const oneYearAgoStr = oneYearAgo.toISOString().split('T')[0];

    // Get all inbox messages count
    const [totalResponse, unreadResponse, olderThanYearResponse] = await Promise.all([
      this.withRetry(() => this.gmail.users.messages.list({
        userId: 'me',
        maxResults: 1,
        q: 'in:inbox'
      })),
      this.withRetry(() => this.gmail.users.messages.list({
        userId: 'me',
        maxResults: 1,
        q: 'in:inbox is:unread'
      })),
      this.withRetry(() => this.gmail.users.messages.list({
        userId: 'me',
        maxResults: 1,
        q: `in:inbox before:${oneYearAgoStr}`
      }))
    ]);

    // Get storage estimate (Gmail doesn't have direct API, use profile)
    const profileResponse = await this.withRetry(() =>
      this.gmail.users.getProfile({ userId: 'me' })
    );

    // Estimate storage by sampling recent messages
    let storageEstimate = 0;
    try {
      const sampleResponse = await this.withRetry(() =>
        this.gmail.users.messages.list({
          userId: 'me',
          maxResults: 100,
          q: 'in:inbox'
        })
      );

      if (sampleResponse.data.messages) {
        const sizes = await Promise.all(
          sampleResponse.data.messages.slice(0, 50).map(async (msg) => {
            try {
              const detail = await this.withRetry(() =>
                this.gmail.users.messages.get({
                  userId: 'me',
                  id: msg.id,
                  format: 'metadata'
                })
              , 3);
              return detail.data.sizeEstimate || 0;
            } catch {
              return 0;
            }
          })
        );
        const avgSize = sizes.reduce((a, b) => a + b, 0) / sizes.length;
        storageEstimate = avgSize * (totalResponse.data.resultSizeEstimate || 0);
      }
    } catch (error) {
      console.error('Storage estimation error:', error.message);
    }

    return {
      totalEmails: totalResponse.data.resultSizeEstimate || 0,
      unreadCount: unreadResponse.data.resultSizeEstimate || 0,
      olderThanYear: olderThanYearResponse.data.resultSizeEstimate || 0,
      storageUsed: storageEstimate,
      email: profileResponse.data.emailAddress
    };
  }

  /**
   * Get quick action statistics
   */
  async getQuickActionStats() {
    const now = new Date();
    const twoYearsAgo = new Date(now - 730 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const oneYearAgo = new Date(now - 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const sixMonthsAgo = new Date(now - 180 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const ninetyDaysAgo = new Date(now - 90 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const queries = {
      olderThan2yr: `in:inbox before:${twoYearsAgo}`,
      olderThan1yr: `in:inbox before:${oneYearAgo}`,
      olderThan6mo: `in:inbox before:${sixMonthsAgo}`,
      unreadOlderThan90d: `in:inbox is:unread before:${ninetyDaysAgo}`,
      largeAttachments: `in:inbox larger:10M has:attachment`,
      oldLargeAttachments: `in:inbox before:${oneYearAgo} larger:5M has:attachment`
    };

    const results = {};
    const promises = Object.entries(queries).map(async ([key, query]) => {
      try {
        const response = await this.withRetry(() =>
          this.gmail.users.messages.list({
            userId: 'me',
            maxResults: 1,
            q: query
          })
        );
        results[key] = {
          count: response.data.resultSizeEstimate || 0,
          query
        };
      } catch (error) {
        console.error(`Error querying ${key}:`, error.message);
        results[key] = { count: 0, query, error: error.message };
      }
    });

    await Promise.all(promises);
    return results;
  }

  /**
   * Build Gmail query from cleanup criteria
   */
  buildQueryFromCriteria(criteria) {
    const parts = ['in:inbox'];

    if (criteria.olderThanDays) {
      const date = new Date(Date.now() - criteria.olderThanDays * 24 * 60 * 60 * 1000);
      parts.push(`before:${date.toISOString().split('T')[0]}`);
    }

    if (criteria.readStatus === 'read') {
      parts.push('is:read');
    } else if (criteria.readStatus === 'unread') {
      parts.push('is:unread');
    }

    if (criteria.minAttachmentSize) {
      parts.push(`larger:${criteria.minAttachmentSize}M has:attachment`);
    }

    if (criteria.excludeStarred) {
      parts.push('-is:starred');
    }

    // Note: Some criteria like "never replied to", "from non-reply senders",
    // "exclude contacts", "exclude financial" require post-processing
    // as Gmail search doesn't directly support these filters

    return parts.join(' ');
  }

  /**
   * Preview emails matching cleanup criteria
   */
  async previewCleanup(criteria, limit = 100) {
    const query = this.buildQueryFromCriteria(criteria);
    let emails = [];
    let pageToken = null;
    let totalEstimate = 0;
    let totalSize = 0;

    try {
      // Get count estimate first
      const countResponse = await this.withRetry(() =>
        this.gmail.users.messages.list({
          userId: 'me',
          maxResults: 1,
          q: query
        })
      );
      totalEstimate = countResponse.data.resultSizeEstimate || 0;

      // Fetch actual emails for preview
      const response = await this.withRetry(() =>
        this.gmail.users.messages.list({
          userId: 'me',
          maxResults: limit,
          q: query
        })
      );

      const messages = response.data.messages || [];

      // Get details for each message
      const detailPromises = messages.map(async (msg) => {
        try {
          const detail = await this.withRetry(() =>
            this.gmail.users.messages.get({
              userId: 'me',
              id: msg.id,
              format: 'metadata',
              metadataHeaders: ['From', 'Subject', 'Date']
            })
          , 3);

          const headers = detail.data.payload?.headers || [];
          const getHeader = (name) => headers.find(h => h.name.toLowerCase() === name.toLowerCase())?.value || '';
          const size = detail.data.sizeEstimate || 0;
          totalSize += size;

          return {
            id: msg.id,
            threadId: detail.data.threadId,
            from: this.parseFrom(getHeader('From')),
            subject: getHeader('Subject') || '(no subject)',
            date: getHeader('Date'),
            size,
            labelIds: detail.data.labelIds || [],
            isUnread: detail.data.labelIds?.includes('UNREAD'),
            isStarred: detail.data.labelIds?.includes('STARRED')
          };
        } catch (error) {
          return null;
        }
      });

      emails = (await Promise.all(detailPromises)).filter(Boolean);

      // Apply post-processing filters
      emails = await this.applyPostFilters(emails, criteria);

    } catch (error) {
      console.error('Preview error:', error);
      throw error;
    }

    return {
      emails,
      totalCount: totalEstimate,
      totalSize,
      query,
      criteria
    };
  }

  /**
   * Apply filters that can't be done via Gmail search
   */
  async applyPostFilters(emails, criteria) {
    let filtered = [...emails];

    // Check for replied emails (we sent to this sender)
    if (criteria.neverReplied) {
      const senderEmails = [...new Set(filtered.map(e => e.from.email))];
      const repliedTo = new Set();

      for (const senderEmail of senderEmails) {
        try {
          const response = await this.withRetry(() =>
            this.gmail.users.messages.list({
              userId: 'me',
              maxResults: 1,
              q: `to:${senderEmail} in:sent`
            })
          , 3);
          if ((response.data.resultSizeEstimate || 0) > 0) {
            repliedTo.add(senderEmail);
          }
        } catch {
          // Ignore errors, keep email in list
        }
      }

      filtered = filtered.filter(e => !repliedTo.has(e.from.email));
    }

    // Exclude subscriptions (has List-Unsubscribe header)
    if (criteria.excludeSubscriptions) {
      // Need to re-fetch with List-Unsubscribe header
      const idsToCheck = filtered.map(e => e.id);
      const subscriptionIds = new Set();

      for (let i = 0; i < idsToCheck.length; i += 20) {
        const batch = idsToCheck.slice(i, i + 20);
        await Promise.all(batch.map(async (id) => {
          try {
            const detail = await this.withRetry(() =>
              this.gmail.users.messages.get({
                userId: 'me',
                id,
                format: 'metadata',
                metadataHeaders: ['List-Unsubscribe']
              })
            , 3);
            const listUnsub = detail.data.payload?.headers?.find(
              h => h.name.toLowerCase() === 'list-unsubscribe'
            );
            if (listUnsub?.value) {
              subscriptionIds.add(id);
            }
          } catch {
            // Ignore
          }
        }));
      }

      filtered = filtered.filter(e => !subscriptionIds.has(e.id));
    }

    // Financial email patterns
    if (criteria.excludeFinancial) {
      const financialPatterns = [
        /bank/i, /statement/i, /invoice/i, /receipt/i, /payment/i,
        /paypal/i, /venmo/i, /chase/i, /wells\s*fargo/i, /capital\s*one/i,
        /citi/i, /amex/i, /american\s*express/i, /discover/i, /visa/i,
        /mastercard/i, /tax/i, /irs/i, /401k/i, /retirement/i, /mortgage/i,
        /loan/i, /credit/i, /transaction/i, /deposit/i, /withdrawal/i
      ];

      filtered = filtered.filter(e => {
        const text = `${e.from.email} ${e.from.name} ${e.subject}`.toLowerCase();
        return !financialPatterns.some(pattern => pattern.test(text));
      });
    }

    return filtered;
  }

  parseFrom(from) {
    const match = from.match(/(?:"?([^"<]*)"?\s*)?<?([^<>\s]+@[^<>\s]+)>?/);
    if (!match || !match[2]) return { email: '', name: '' };
    return {
      email: match[2]?.toLowerCase().trim(),
      name: match[1]?.trim() || match[2]?.split('@')[0] || ''
    };
  }

  /**
   * Execute cleanup (move to trash)
   */
  async executeCleanup(messageIds, cleanupId) {
    if (!messageIds || messageIds.length === 0) {
      return { deleted: 0, error: 'No messages to delete' };
    }

    const batchSize = 100;
    let deleted = 0;
    let reclaimedStorage = 0;
    const deletedIds = [];

    this.onProgress({
      status: 'running',
      cleanupId,
      processed: 0,
      total: messageIds.length,
      deleted: 0,
      reclaimedStorage: 0,
      message: 'Starting cleanup...'
    });

    for (let i = 0; i < messageIds.length; i += batchSize) {
      if (this.cancelled) {
        this.onProgress({
          status: 'cancelled',
          cleanupId,
          processed: i,
          total: messageIds.length,
          deleted,
          reclaimedStorage,
          message: 'Cleanup cancelled'
        });
        break;
      }

      const batch = messageIds.slice(i, i + batchSize);

      try {
        // Get sizes before deletion for storage tracking
        const sizePromises = batch.map(async (id) => {
          try {
            const msg = await this.withRetry(() =>
              this.gmail.users.messages.get({
                userId: 'me',
                id,
                format: 'metadata'
              })
            , 3);
            return msg.data.sizeEstimate || 0;
          } catch {
            return 0;
          }
        });
        const sizes = await Promise.all(sizePromises);
        const batchSize = sizes.reduce((a, b) => a + b, 0);

        await this.withRetry(() =>
          this.gmail.users.messages.batchModify({
            userId: 'me',
            requestBody: {
              ids: batch,
              addLabelIds: ['TRASH']
            }
          })
        );

        deleted += batch.length;
        reclaimedStorage += batchSize;
        deletedIds.push(...batch);

        this.onProgress({
          status: 'running',
          cleanupId,
          processed: Math.min(i + batchSize, messageIds.length),
          total: messageIds.length,
          deleted,
          reclaimedStorage,
          message: `Deleting emails... ${deleted} moved to trash`
        });

        // Small delay to avoid rate limits
        if (i + batchSize < messageIds.length) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      } catch (error) {
        console.error('Batch delete error:', error.message);
        // Continue with next batch
      }
    }

    // Store for undo
    const historyEntry = {
      id: cleanupId,
      deletedIds,
      deletedCount: deleted,
      reclaimedStorage,
      timestamp: Date.now(),
      expiresAt: Date.now() + 30000 // 30 second undo window
    };
    this.cleanupHistory.push(historyEntry);

    this.onProgress({
      status: this.cancelled ? 'cancelled' : 'complete',
      cleanupId,
      processed: messageIds.length,
      total: messageIds.length,
      deleted,
      reclaimedStorage,
      message: this.cancelled
        ? `Cancelled. ${deleted} emails moved to trash.`
        : `Complete! ${deleted} emails moved to trash.`,
      canUndo: true,
      undoExpiresAt: historyEntry.expiresAt
    });

    return {
      cleanupId,
      deleted,
      reclaimedStorage,
      canUndo: true,
      undoExpiresAt: historyEntry.expiresAt
    };
  }

  /**
   * Undo a cleanup operation
   */
  async undoCleanup(cleanupId) {
    const entry = this.cleanupHistory.find(h => h.id === cleanupId);

    if (!entry) {
      return { success: false, error: 'Cleanup not found in history' };
    }

    if (Date.now() > entry.expiresAt) {
      return { success: false, error: 'Undo window expired' };
    }

    const batchSize = 100;
    let restored = 0;

    for (let i = 0; i < entry.deletedIds.length; i += batchSize) {
      const batch = entry.deletedIds.slice(i, i + batchSize);

      try {
        await this.withRetry(() =>
          this.gmail.users.messages.batchModify({
            userId: 'me',
            requestBody: {
              ids: batch,
              removeLabelIds: ['TRASH']
            }
          })
        );
        restored += batch.length;
      } catch (error) {
        console.error('Restore batch error:', error.message);
      }
    }

    // Remove from history
    const index = this.cleanupHistory.findIndex(h => h.id === cleanupId);
    if (index > -1) {
      this.cleanupHistory.splice(index, 1);
    }

    return {
      success: true,
      restored,
      message: `Restored ${restored} emails from trash`
    };
  }

  /**
   * Get cleanup history
   */
  getHistory() {
    // Remove expired entries
    const now = Date.now();
    this.cleanupHistory = this.cleanupHistory.filter(h => h.expiresAt > now);
    return this.cleanupHistory;
  }
}

/**
 * Format bytes to human readable
 */
export function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

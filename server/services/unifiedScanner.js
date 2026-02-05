import { getGmailClient } from './gmail.js';
import { categorize, calculateFrequency } from './categorizer.js';
import { detectSmartCategory, isProtectedEmail, CATEGORIES } from './smartCategorizer.js';
import { calculateEngagementScore, isInactiveSender, isLowEngagement } from './senderAnalyzer.js';

/**
 * Unified Scanner Service
 * Performs a single comprehensive scan that collects all data in one pass:
 * - Subscription detection
 * - Email categorization
 * - Sender profiles with engagement metrics
 * - Inbox stats
 */
export class UnifiedScanner {
  constructor(tokens, onProgress) {
    this.gmail = getGmailClient(tokens);
    this.onProgress = onProgress || (() => {});
    this.cancelled = false;

    // Data collections
    this.senderMap = new Map(); // For subscription detection
    this.emailsByCategory = new Map(); // For category scanning
    this.senderAnalysis = new Map(); // For sender engagement

    // Initialize categories
    for (const cat of CATEGORIES) {
      this.emailsByCategory.set(cat, []);
    }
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
          console.log(`Rate limited, retrying in ${Math.round(delay)}ms (attempt ${attempt + 1}/${maxRetries})`);
          await new Promise(resolve => setTimeout(resolve, delay));
        } else {
          throw error;
        }
      }
    }
  }

  /**
   * Perform a unified scan that collects all data types in a single pass
   */
  async scan(timeRange = 'all') {
    const query = this.buildQuery(timeRange);
    let pageToken = null;
    let totalProcessed = 0;
    let totalEstimate = 0;
    let pagesProcessed = 0;
    const scanStartTime = Date.now();

    try {
      // First, get total count estimate
      const initialList = await this.withRetry(() =>
        this.gmail.users.messages.list({
          userId: 'me',
          q: query,
          maxResults: 1
        })
      );
      totalEstimate = initialList.data.resultSizeEstimate || 0;

      this.onProgress({
        status: 'scanning',
        phase: 'collecting',
        processed: 0,
        total: totalEstimate,
        message: `Starting unified scan of ~${totalEstimate.toLocaleString()} emails...`,
        subscriptions: { status: 'in_progress' },
        categories: { status: 'in_progress' },
        senders: { status: 'in_progress' },
        inbox: { status: 'pending' }
      });

      // Process all messages in a single pass
      do {
        if (this.cancelled) {
          this.onProgress({ status: 'cancelled', processed: totalProcessed });
          return null;
        }

        const response = await this.withRetry(() =>
          this.gmail.users.messages.list({
            userId: 'me',
            q: query,
            maxResults: 100,
            pageToken
          })
        );

        pagesProcessed++;
        const messages = response.data.messages || [];

        // Update estimate based on actual data
        if (response.data.nextPageToken && pagesProcessed > 1) {
          const newEstimate = Math.max(totalEstimate, totalProcessed + messages.length + 100);
          if (newEstimate > totalEstimate) {
            totalEstimate = newEstimate;
          }
        }

        // Process in smaller batches
        for (let i = 0; i < messages.length; i += 20) {
          if (this.cancelled) break;

          const batch = messages.slice(i, i + 20);
          await this.processBatch(batch);
          totalProcessed += batch.length;

          this.onProgress({
            status: 'scanning',
            phase: 'collecting',
            processed: totalProcessed,
            total: totalEstimate,
            message: `Scanning... ${totalProcessed.toLocaleString()} emails processed`,
            subscriptions: { status: 'in_progress', count: this.senderMap.size },
            categories: { status: 'in_progress', count: this.getTotalCategorizedCount() },
            senders: { status: 'in_progress', count: this.senderAnalysis.size },
            inbox: { status: 'pending' }
          });

          // Small delay between batches
          if (i + 20 < messages.length) {
            await new Promise(resolve => setTimeout(resolve, 100));
          }
        }

        pageToken = response.data.nextPageToken;

        if (pageToken) {
          await new Promise(resolve => setTimeout(resolve, 200));
        }
      } while (pageToken && !this.cancelled);

      // Calculate reply rates for sender analysis
      this.onProgress({
        status: 'scanning',
        phase: 'analyzing',
        processed: totalProcessed,
        total: totalProcessed,
        message: 'Calculating engagement metrics...',
        subscriptions: { status: 'complete' },
        categories: { status: 'complete' },
        senders: { status: 'analyzing' },
        inbox: { status: 'pending' }
      });

      await this.calculateReplyRates();

      // Get inbox stats
      this.onProgress({
        status: 'scanning',
        phase: 'inbox',
        processed: totalProcessed,
        total: totalProcessed,
        message: 'Gathering inbox statistics...',
        subscriptions: { status: 'complete' },
        categories: { status: 'complete' },
        senders: { status: 'complete' },
        inbox: { status: 'in_progress' }
      });

      const inboxStats = await this.getInboxStats();

      // Build final results
      const subscriptions = this.buildSubscriptionList();
      const categories = this.buildCategoryResults();
      const senders = this.buildSenderList();
      const scanDuration = Date.now() - scanStartTime;

      const result = {
        subscriptions,
        categories,
        senders,
        inbox: inboxStats,
        meta: {
          scanTime: new Date().toISOString(),
          scanDuration,
          timeRange,
          totalEmailsScanned: totalProcessed,
          stats: {
            subscriptionCount: subscriptions.length,
            categoryCount: Object.keys(categories.stats).length,
            senderCount: senders.length,
            totalEmails: totalProcessed
          }
        }
      };

      this.onProgress({
        status: 'complete',
        phase: 'done',
        processed: totalProcessed,
        total: totalProcessed,
        message: `Scan complete! Analyzed ${totalProcessed.toLocaleString()} emails.`,
        subscriptions: { status: 'complete', count: subscriptions.length },
        categories: { status: 'complete', count: Object.keys(categories.stats).length },
        senders: { status: 'complete', count: senders.length },
        inbox: { status: 'complete' },
        result
      });

      return result;
    } catch (error) {
      console.error('Unified scan error:', error);
      this.onProgress({
        status: 'error',
        processed: totalProcessed,
        total: totalEstimate,
        message: `Error: ${error.message}. Processed ${totalProcessed} emails before error.`
      });
      throw error;
    }
  }

  buildQuery(timeRange) {
    const now = new Date();
    switch (timeRange) {
      case '30days':
        return `after:${new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}`;
      case '6months':
        return `after:${new Date(now - 180 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}`;
      case '1year':
        return `after:${new Date(now - 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]}`;
      default:
        return '';
    }
  }

  async processBatch(messages) {
    const promises = messages.map(msg => this.processMessage(msg.id));
    await Promise.allSettled(promises);
  }

  async processMessage(messageId) {
    try {
      const response = await this.withRetry(() =>
        this.gmail.users.messages.get({
          userId: 'me',
          id: messageId,
          format: 'metadata',
          metadataHeaders: ['From', 'Subject', 'Date', 'List-Unsubscribe', 'List-Unsubscribe-Post']
        })
      , 3);

      const headers = response.data.payload?.headers || [];
      const getHeader = (name) => headers.find(h => h.name.toLowerCase() === name.toLowerCase())?.value || '';

      const from = getHeader('From');
      const subject = getHeader('Subject');
      const date = getHeader('Date');
      const listUnsubscribe = getHeader('List-Unsubscribe');
      const listUnsubscribePost = getHeader('List-Unsubscribe-Post');
      const sizeEstimate = response.data.sizeEstimate || 0;
      const labelIds = response.data.labelIds || [];
      const isUnread = labelIds.includes('UNREAD');

      const { email, name } = this.parseFrom(from);
      if (!email) return;

      // Create email data object for categorization
      const emailData = {
        id: messageId,
        senderEmail: email,
        senderName: name,
        subject,
        date,
        sizeEstimate,
        isUnread,
        isProtected: isProtectedEmail(email)
      };

      // 1. Update sender map for subscriptions
      this.updateSenderMap(email, name, date, sizeEstimate, subject, messageId, listUnsubscribe, listUnsubscribePost);

      // 2. Categorize the email
      const category = detectSmartCategory(emailData);
      this.emailsByCategory.get(category).push(emailData);

      // 3. Update sender analysis for engagement tracking
      this.updateSenderAnalysis(email, name, date, sizeEstimate, messageId, subject, isUnread, listUnsubscribe);

    } catch (error) {
      console.error(`Error processing message ${messageId}:`, error.message);
    }
  }

  updateSenderMap(email, name, date, sizeEstimate, subject, messageId, listUnsubscribe, listUnsubscribePost) {
    if (!this.senderMap.has(email)) {
      this.senderMap.set(email, {
        senderEmail: email,
        senderName: name,
        emailCount: 0,
        firstEmailDate: date,
        lastEmailDate: date,
        storageSizeBytes: 0,
        subjects: [],
        listUnsubscribe: null,
        hasListUnsubscribePost: false,
        messageIds: []
      });
    }

    const sender = this.senderMap.get(email);
    sender.emailCount++;
    sender.storageSizeBytes += sizeEstimate;
    sender.messageIds.push(messageId);

    const parsedDate = new Date(date);
    const firstDate = new Date(sender.firstEmailDate);
    const lastDate = new Date(sender.lastEmailDate);

    if (parsedDate < firstDate) sender.firstEmailDate = date;
    if (parsedDate > lastDate) sender.lastEmailDate = date;

    if (sender.subjects.length < 10) {
      sender.subjects.push(subject);
    }

    if (listUnsubscribe && !sender.listUnsubscribe) {
      sender.listUnsubscribe = listUnsubscribe;
      sender.hasListUnsubscribePost = listUnsubscribePost?.toLowerCase().includes('one-click');
    }
  }

  updateSenderAnalysis(email, name, date, sizeEstimate, messageId, subject, isUnread, listUnsubscribe) {
    if (!this.senderAnalysis.has(email)) {
      this.senderAnalysis.set(email, {
        email,
        name,
        totalEmails: 0,
        readCount: 0,
        replyCount: 0,
        firstEmailDate: date,
        lastEmailDate: date,
        totalSize: 0,
        isSubscription: !!listUnsubscribe,
        messageIds: [],
        recentEmails: []
      });
    }

    const sender = this.senderAnalysis.get(email);
    sender.totalEmails++;
    sender.totalSize += sizeEstimate;
    sender.messageIds.push(messageId);

    if (!isUnread) {
      sender.readCount++;
    }

    const currentDate = new Date(date);
    if (new Date(sender.firstEmailDate) > currentDate) {
      sender.firstEmailDate = date;
    }
    if (new Date(sender.lastEmailDate) < currentDate) {
      sender.lastEmailDate = date;
    }

    if (sender.recentEmails.length < 5) {
      sender.recentEmails.push({
        id: messageId,
        subject,
        date,
        isUnread
      });
    }

    if (name && (!sender.name || sender.name === email.split('@')[0])) {
      sender.name = name;
    }
  }

  async calculateReplyRates() {
    const senderEmails = Array.from(this.senderAnalysis.keys());

    for (let i = 0; i < senderEmails.length; i += 10) {
      if (this.cancelled) break;

      const batch = senderEmails.slice(i, i + 10);

      await Promise.allSettled(batch.map(async (senderEmail) => {
        try {
          const response = await this.withRetry(() =>
            this.gmail.users.messages.list({
              userId: 'me',
              q: `to:${senderEmail} in:sent`,
              maxResults: 100
            })
          , 3);

          const replyCount = response.data.resultSizeEstimate || 0;
          const sender = this.senderAnalysis.get(senderEmail);
          if (sender) {
            sender.replyCount = Math.min(replyCount, sender.totalEmails);
          }
        } catch (error) {
          console.error(`Error checking replies to ${senderEmail}:`, error.message);
        }
      }));

      if (i + 10 < senderEmails.length) {
        await new Promise(resolve => setTimeout(resolve, 200));
      }
    }
  }

  async getInboxStats() {
    const oneYearAgo = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
    const oneYearAgoStr = oneYearAgo.toISOString().split('T')[0];

    try {
      const [totalResponse, unreadResponse, olderThanYearResponse, profileResponse] = await Promise.all([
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
        })),
        this.withRetry(() => this.gmail.users.getProfile({ userId: 'me' }))
      ]);

      return {
        totalEmails: totalResponse.data.resultSizeEstimate || 0,
        unreadCount: unreadResponse.data.resultSizeEstimate || 0,
        olderThanYear: olderThanYearResponse.data.resultSizeEstimate || 0,
        email: profileResponse.data.emailAddress
      };
    } catch (error) {
      console.error('Error getting inbox stats:', error);
      return {
        totalEmails: 0,
        unreadCount: 0,
        olderThanYear: 0,
        email: null
      };
    }
  }

  parseFrom(from) {
    // Match "Name" <email> or Name <email> or just <email> or just email
    const match = from.match(/^(?:"?([^"<]+)"?\s+)?<?([^<>\s]+@[^<>\s]+)>?$/);
    if (!match) return { email: null, name: null };
    return {
      email: match[2]?.toLowerCase().trim(),
      name: match[1]?.trim() || match[2]?.split('@')[0] || ''
    };
  }

  getTotalCategorizedCount() {
    let total = 0;
    for (const emails of this.emailsByCategory.values()) {
      total += emails.length;
    }
    return total;
  }

  buildSubscriptionList() {
    const subscriptions = [];

    for (const [email, data] of this.senderMap) {
      if (data.emailCount < 3 && !data.listUnsubscribe) continue;

      const { category, isProtected } = categorize(email, data.senderName, data.subjects);
      const frequency = calculateFrequency(data.firstEmailDate, data.lastEmailDate, data.emailCount);

      let unsubscribeMethod = 'none';
      if (data.listUnsubscribe) {
        unsubscribeMethod = 'header';
      }

      subscriptions.push({
        id: Buffer.from(email).toString('base64'),
        senderEmail: email,
        senderName: data.senderName,
        emailCount: data.emailCount,
        firstEmailDate: data.firstEmailDate,
        lastEmailDate: data.lastEmailDate,
        frequency,
        storageSizeBytes: data.storageSizeBytes,
        unsubscribeMethod,
        listUnsubscribe: data.listUnsubscribe,
        hasListUnsubscribePost: data.hasListUnsubscribePost,
        category,
        isProtected,
        messageIds: data.messageIds,
        status: 'none'
      });
    }

    subscriptions.sort((a, b) => b.emailCount - a.emailCount);
    return subscriptions;
  }

  buildCategoryResults() {
    const stats = {};
    let totalEmails = 0;
    let totalSize = 0;
    let totalUnread = 0;

    for (const [category, emails] of this.emailsByCategory) {
      const categorySize = emails.reduce((sum, e) => sum + e.sizeEstimate, 0);
      const categoryUnread = emails.filter(e => e.isUnread).length;

      stats[category] = {
        count: emails.length,
        sizeBytes: categorySize,
        unreadCount: categoryUnread
      };

      totalEmails += emails.length;
      totalSize += categorySize;
      totalUnread += categoryUnread;
    }

    stats.total = {
      count: totalEmails,
      sizeBytes: totalSize,
      unreadCount: totalUnread
    };

    return {
      emailsByCategory: Object.fromEntries(this.emailsByCategory),
      stats
    };
  }

  buildSenderList() {
    const senderList = [];

    for (const [email, data] of this.senderAnalysis) {
      const replyRate = data.totalEmails > 0 ? data.replyCount / data.totalEmails : 0;
      const readRate = data.totalEmails > 0 ? data.readCount / data.totalEmails : 0;

      senderList.push({
        id: email,
        email,
        name: data.name || email.split('@')[0],
        totalEmails: data.totalEmails,
        readCount: data.readCount,
        replyCount: data.replyCount,
        replyRate,
        readRate,
        engagementScore: calculateEngagementScore(replyRate, readRate),
        firstEmailDate: data.firstEmailDate,
        lastEmailDate: data.lastEmailDate,
        totalSize: data.totalSize,
        isSubscription: data.isSubscription,
        isInactive: isInactiveSender(data.lastEmailDate),
        isLowEngagement: isLowEngagement(replyRate, readRate),
        messageIds: data.messageIds,
        recentEmails: data.recentEmails.slice(0, 3)
      });
    }

    senderList.sort((a, b) => b.totalEmails - a.totalEmails);
    return senderList;
  }
}

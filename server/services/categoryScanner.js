import { getGmailClient } from './gmail.js';
import { detectSmartCategory, isProtectedEmail, CATEGORIES } from './smartCategorizer.js';

export class CategoryScanner {
  constructor(tokens, onProgress) {
    this.gmail = getGmailClient(tokens);
    this.onProgress = onProgress;
    this.cancelled = false;
    this.emailsByCategory = new Map();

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
          await new Promise(resolve => setTimeout(resolve, delay));
        } else {
          throw error;
        }
      }
    }
  }

  async scan(timeRange = 'all') {
    const query = this.buildQuery(timeRange);
    let pageToken = null;
    let totalProcessed = 0;
    let totalEstimate = 0;

    try {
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
        processed: 0,
        total: totalEstimate,
        message: `Starting category scan of ~${totalEstimate.toLocaleString()} emails...`
      });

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

        const messages = response.data.messages || [];

        if (response.data.nextPageToken) {
          totalEstimate = Math.max(totalEstimate, totalProcessed + messages.length + 100);
        }

        for (let i = 0; i < messages.length; i += 20) {
          if (this.cancelled) break;

          const batch = messages.slice(i, i + 20);
          await this.processBatch(batch);
          totalProcessed += batch.length;

          this.onProgress({
            status: 'scanning',
            processed: totalProcessed,
            total: totalEstimate,
            message: `Categorizing... ${totalProcessed.toLocaleString()} emails processed`
          });

          if (i + 20 < messages.length) {
            await new Promise(resolve => setTimeout(resolve, 100));
          }
        }

        pageToken = response.data.nextPageToken;

        if (pageToken) {
          await new Promise(resolve => setTimeout(resolve, 200));
        }
      } while (pageToken && !this.cancelled);

      const stats = this.buildStats();

      this.onProgress({
        status: 'complete',
        processed: totalProcessed,
        total: totalProcessed,
        message: `Scan complete! Categorized ${totalProcessed.toLocaleString()} emails.`
      });

      return {
        emailsByCategory: Object.fromEntries(this.emailsByCategory),
        stats
      };
    } catch (error) {
      console.error('Category scan error:', error);
      this.onProgress({
        status: 'error',
        processed: totalProcessed,
        total: totalEstimate,
        message: `Error: ${error.message}`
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
          metadataHeaders: ['From', 'Subject', 'Date']
        })
      , 3);

      const headers = response.data.payload?.headers || [];
      const getHeader = (name) => headers.find(h => h.name.toLowerCase() === name.toLowerCase())?.value || '';

      const from = getHeader('From');
      const subject = getHeader('Subject');
      const date = getHeader('Date');
      const sizeEstimate = response.data.sizeEstimate || 0;
      const labelIds = response.data.labelIds || [];
      const isUnread = labelIds.includes('UNREAD');

      const { email, name } = this.parseFrom(from);
      if (!email) return;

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

      const category = detectSmartCategory(emailData);
      this.emailsByCategory.get(category).push(emailData);
    } catch (error) {
      console.error(`Error processing message ${messageId}:`, error.message);
    }
  }

  parseFrom(from) {
    const match = from.match(/(?:"?([^"<]*)"?\s*)?<?([^<>\s]+@[^<>\s]+)>?/);
    if (!match) return { email: null, name: null };
    return {
      email: match[2]?.toLowerCase().trim(),
      name: match[1]?.trim() || match[2]?.split('@')[0] || ''
    };
  }

  buildStats() {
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

    return stats;
  }
}

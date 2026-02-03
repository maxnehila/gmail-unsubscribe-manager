import { getGmailClient } from './gmail.js';

/**
 * Calculates engagement score based on reply and read rates
 * @param {number} replyRate - Reply rate as decimal (0-1)
 * @param {number} readRate - Read rate as decimal (0-1)
 * @returns {'high' | 'medium' | 'low'}
 */
export function calculateEngagementScore(replyRate, readRate) {
  if (replyRate > 0.5 || readRate > 0.8) {
    return 'high';
  }
  if (replyRate > 0 || readRate > 0.3) {
    return 'medium';
  }
  return 'low';
}

/**
 * Checks if a sender is inactive (no email in 6+ months)
 * @param {string} lastEmailDate - ISO date string
 * @returns {boolean}
 */
export function isInactiveSender(lastEmailDate) {
  if (!lastEmailDate) return true;
  const sixMonthsAgo = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000);
  return new Date(lastEmailDate) < sixMonthsAgo;
}

/**
 * Checks if sender has low engagement
 * @param {number} replyRate - Reply rate as decimal
 * @param {number} readRate - Read rate as decimal
 * @returns {boolean}
 */
export function isLowEngagement(replyRate, readRate) {
  return replyRate === 0 && readRate < 0.1;
}

export class SenderAnalyzer {
  constructor(tokens, onProgress) {
    this.gmail = getGmailClient(tokens);
    this.onProgress = onProgress || (() => {});
    this.cancelled = false;
    this.senders = new Map();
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
      // Get initial estimate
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
        message: `Starting sender audit of ~${totalEstimate.toLocaleString()} emails...`
      });

      // Process all emails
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

        // Process in batches
        for (let i = 0; i < messages.length; i += 20) {
          if (this.cancelled) break;

          const batch = messages.slice(i, i + 20);
          await this.processBatch(batch);
          totalProcessed += batch.length;

          this.onProgress({
            status: 'scanning',
            processed: totalProcessed,
            total: totalEstimate,
            message: `Analyzing senders... ${totalProcessed.toLocaleString()} emails processed`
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

      // Now check for replies to calculate reply rate
      await this.calculateReplyRates();

      const senderList = this.buildSenderList();

      this.onProgress({
        status: 'complete',
        processed: totalProcessed,
        total: totalProcessed,
        message: `Audit complete! Analyzed ${this.senders.size} senders.`
      });

      return senderList;
    } catch (error) {
      console.error('Sender audit error:', error);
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
          metadataHeaders: ['From', 'Subject', 'Date', 'List-Unsubscribe']
        })
      , 3);

      const headers = response.data.payload?.headers || [];
      const getHeader = (name) => headers.find(h => h.name.toLowerCase() === name.toLowerCase())?.value || '';

      const from = getHeader('From');
      const subject = getHeader('Subject');
      const date = getHeader('Date');
      const listUnsubscribe = getHeader('List-Unsubscribe');
      const sizeEstimate = response.data.sizeEstimate || 0;
      const labelIds = response.data.labelIds || [];
      const isUnread = labelIds.includes('UNREAD');

      const { email, name } = this.parseFrom(from);
      if (!email) return;

      if (!this.senders.has(email)) {
        this.senders.set(email, {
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

      const sender = this.senders.get(email);
      sender.totalEmails++;
      sender.totalSize += sizeEstimate;
      sender.messageIds.push(messageId);

      if (!isUnread) {
        sender.readCount++;
      }

      // Update date range
      const currentDate = new Date(date);
      if (new Date(sender.firstEmailDate) > currentDate) {
        sender.firstEmailDate = date;
      }
      if (new Date(sender.lastEmailDate) < currentDate) {
        sender.lastEmailDate = date;
      }

      // Keep track of recent emails (up to 5)
      if (sender.recentEmails.length < 5) {
        sender.recentEmails.push({
          id: messageId,
          subject,
          date,
          isUnread
        });
      }

      // Update name if we get a better one
      if (name && (!sender.name || sender.name === email.split('@')[0])) {
        sender.name = name;
      }
    } catch (error) {
      console.error(`Error processing message ${messageId}:`, error.message);
    }
  }

  async calculateReplyRates() {
    this.onProgress({
      status: 'analyzing',
      message: 'Calculating reply rates...'
    });

    // For each sender, check if we have sent emails to them
    const senderEmails = Array.from(this.senders.keys());

    for (let i = 0; i < senderEmails.length; i += 10) {
      if (this.cancelled) break;

      const batch = senderEmails.slice(i, i + 10);

      await Promise.allSettled(batch.map(async (senderEmail) => {
        try {
          // Search for emails we sent TO this sender
          const response = await this.withRetry(() =>
            this.gmail.users.messages.list({
              userId: 'me',
              q: `to:${senderEmail} in:sent`,
              maxResults: 100
            })
          , 3);

          const replyCount = response.data.resultSizeEstimate || 0;
          const sender = this.senders.get(senderEmail);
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

  parseFrom(from) {
    const match = from.match(/(?:"?([^"<]*)"?\s*)?<?([^<>\s]+@[^<>\s]+)>?/);
    if (!match || !match[2]) return { email: null, name: null };
    return {
      email: match[2]?.toLowerCase().trim(),
      name: match[1]?.trim() || match[2]?.split('@')[0] || ''
    };
  }

  buildSenderList() {
    const senderList = [];

    for (const [email, data] of this.senders) {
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

    // Sort by total emails descending
    senderList.sort((a, b) => b.totalEmails - a.totalEmails);

    return senderList;
  }

  /**
   * Generate insights from sender data
   */
  static generateInsights(senders) {
    const neverReplied = senders.filter(s => s.replyCount === 0);
    const neverRead = senders.filter(s => s.readRate === 0);
    const inactive = senders.filter(s => s.isInactive);
    const lowEngagement = senders.filter(s => s.isLowEngagement);
    const highVolume = senders.filter(s => s.totalEmails > 50);

    return {
      neverReplied: {
        count: neverReplied.length,
        emailCount: neverReplied.reduce((sum, s) => sum + s.totalEmails, 0),
        sizeBytes: neverReplied.reduce((sum, s) => sum + s.totalSize, 0)
      },
      neverRead: {
        count: neverRead.length,
        emailCount: neverRead.reduce((sum, s) => sum + s.totalEmails, 0),
        sizeBytes: neverRead.reduce((sum, s) => sum + s.totalSize, 0)
      },
      inactive: {
        count: inactive.length,
        emailCount: inactive.reduce((sum, s) => sum + s.totalEmails, 0),
        sizeBytes: inactive.reduce((sum, s) => sum + s.totalSize, 0)
      },
      lowEngagement: {
        count: lowEngagement.length,
        emailCount: lowEngagement.reduce((sum, s) => sum + s.totalEmails, 0),
        sizeBytes: lowEngagement.reduce((sum, s) => sum + s.totalSize, 0)
      },
      highVolume: {
        count: highVolume.length,
        emailCount: highVolume.reduce((sum, s) => sum + s.totalEmails, 0),
        sizeBytes: highVolume.reduce((sum, s) => sum + s.totalSize, 0)
      },
      total: {
        senderCount: senders.length,
        emailCount: senders.reduce((sum, s) => sum + s.totalEmails, 0),
        sizeBytes: senders.reduce((sum, s) => sum + s.totalSize, 0)
      }
    };
  }
}

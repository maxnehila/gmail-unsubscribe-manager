import { getGmailClient } from './gmail.js';
import { categorize, calculateFrequency } from './categorizer.js';

export class Scanner {
  constructor(tokens, onProgress) {
    this.gmail = getGmailClient(tokens);
    this.onProgress = onProgress;
    this.cancelled = false;
    this.senderMap = new Map();
  }

  cancel() {
    this.cancelled = true;
  }

  // Exponential backoff for rate limiting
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

  async scan(timeRange = 'all') {
    const query = this.buildQuery(timeRange);
    let pageToken = null;
    let totalProcessed = 0;
    let totalEstimate = 0;
    let pagesProcessed = 0;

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
        processed: 0,
        total: totalEstimate,
        message: `Starting scan of ~${totalEstimate.toLocaleString()} emails...`
      });

      // Process all messages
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

        // Update estimate based on actual data - if we have more pages, the estimate was low
        if (response.data.nextPageToken && pagesProcessed > 1) {
          // More accurate estimate: if we're still getting pages, total is at least processed + remaining
          const newEstimate = Math.max(totalEstimate, totalProcessed + messages.length + 100);
          if (newEstimate > totalEstimate) {
            totalEstimate = newEstimate;
          }
        }

        // Process in smaller batches to avoid overwhelming the API
        for (let i = 0; i < messages.length; i += 20) {
          if (this.cancelled) break;

          const batch = messages.slice(i, i + 20);
          await this.processBatch(batch);
          totalProcessed += batch.length;

          this.onProgress({
            status: 'scanning',
            processed: totalProcessed,
            total: totalEstimate,
            message: `Scanning... ${totalProcessed.toLocaleString()} emails processed`
          });

          // Small delay between batches to avoid rate limiting
          if (i + 20 < messages.length) {
            await new Promise(resolve => setTimeout(resolve, 100));
          }
        }

        pageToken = response.data.nextPageToken;

        // Small delay between pages to avoid rate limiting
        if (pageToken) {
          await new Promise(resolve => setTimeout(resolve, 200));
        }
      } while (pageToken && !this.cancelled);

      // Convert senderMap to array and enrich with categories
      const subscriptions = this.buildSubscriptionList();

      this.onProgress({
        status: 'complete',
        processed: totalProcessed,
        total: totalProcessed,
        message: `Scan complete! Found ${subscriptions.length} senders from ${totalProcessed.toLocaleString()} emails.`
      });

      return subscriptions;
    } catch (error) {
      console.error('Scan error:', error);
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
    let query = '';
    const now = new Date();

    switch (timeRange) {
      case '30days':
        const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);
        query = `after:${thirtyDaysAgo.toISOString().split('T')[0]}`;
        break;
      case '6months':
        const sixMonthsAgo = new Date(now - 180 * 24 * 60 * 60 * 1000);
        query = `after:${sixMonthsAgo.toISOString().split('T')[0]}`;
        break;
      case '1year':
        const oneYearAgo = new Date(now - 365 * 24 * 60 * 60 * 1000);
        query = `after:${oneYearAgo.toISOString().split('T')[0]}`;
        break;
      default:
        query = '';
    }

    return query;
  }

  async processBatch(messages) {
    // Use allSettled to continue even if some messages fail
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
      , 3); // 3 retries for individual messages

      const headers = response.data.payload?.headers || [];
      const getHeader = (name) => headers.find(h => h.name.toLowerCase() === name.toLowerCase())?.value || '';

      const from = getHeader('From');
      const subject = getHeader('Subject');
      const date = getHeader('Date');
      const listUnsubscribe = getHeader('List-Unsubscribe');
      const listUnsubscribePost = getHeader('List-Unsubscribe-Post');
      const sizeEstimate = response.data.sizeEstimate || 0;

      // Parse sender email and name
      const { email, name } = this.parseFrom(from);
      if (!email) return;

      // Update sender map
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

      // Track dates
      const parsedDate = new Date(date);
      const firstDate = new Date(sender.firstEmailDate);
      const lastDate = new Date(sender.lastEmailDate);

      if (parsedDate < firstDate) sender.firstEmailDate = date;
      if (parsedDate > lastDate) sender.lastEmailDate = date;

      // Track subjects for categorization
      if (sender.subjects.length < 10) {
        sender.subjects.push(subject);
      }

      // Track unsubscribe header
      if (listUnsubscribe && !sender.listUnsubscribe) {
        sender.listUnsubscribe = listUnsubscribe;
        sender.hasListUnsubscribePost = listUnsubscribePost?.toLowerCase().includes('one-click');
      }
    } catch (error) {
      // Skip messages we can't read
      console.error(`Error processing message ${messageId}:`, error.message);
    }
  }

  parseFrom(from) {
    // Handle formats: "Name <email@domain.com>" or "email@domain.com"
    const match = from.match(/(?:"?([^"<]*)"?\s*)?<?([^<>\s]+@[^<>\s]+)>?/);
    if (!match) return { email: null, name: null };

    return {
      email: match[2]?.toLowerCase().trim(),
      name: match[1]?.trim() || match[2]?.split('@')[0] || ''
    };
  }

  buildSubscriptionList() {
    const subscriptions = [];

    for (const [email, data] of this.senderMap) {
      // Only include senders with 3+ emails OR have unsubscribe header
      if (data.emailCount < 3 && !data.listUnsubscribe) continue;

      const { category, isProtected } = categorize(email, data.senderName, data.subjects);
      const frequency = calculateFrequency(data.firstEmailDate, data.lastEmailDate, data.emailCount);

      let unsubscribeMethod = 'none';
      if (data.listUnsubscribe) {
        unsubscribeMethod = 'header';
      }
      // Note: body link detection would require full message fetch, skipping for performance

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
        status: 'none' // none, keep, queued, unsubscribed, deleted
      });
    }

    // Sort by email count descending
    subscriptions.sort((a, b) => b.emailCount - a.emailCount);

    return subscriptions;
  }
}

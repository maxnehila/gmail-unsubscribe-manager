import { getGmailClient } from './gmail.js';

export class Unsubscriber {
  constructor(tokens) {
    this.gmail = getGmailClient(tokens);
  }

  async unsubscribe(subscription) {
    const { listUnsubscribe, hasListUnsubscribePost, senderEmail } = subscription;

    if (!listUnsubscribe) {
      return { success: false, method: 'none', message: 'No unsubscribe method available' };
    }

    // Parse List-Unsubscribe header
    // Format: <mailto:unsub@example.com>, <https://example.com/unsub>
    const urls = listUnsubscribe.match(/<([^>]+)>/g)?.map(u => u.slice(1, -1)) || [];

    const httpsUrl = urls.find(u => u.startsWith('https://') || u.startsWith('http://'));
    const mailtoUrl = urls.find(u => u.startsWith('mailto:'));

    // Try HTTPS one-click first if supported
    if (httpsUrl && hasListUnsubscribePost) {
      try {
        const response = await fetch(httpsUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: 'List-Unsubscribe=One-Click'
        });

        if (response.ok) {
          return {
            success: true,
            method: 'one-click',
            message: 'Successfully unsubscribed via one-click'
          };
        }
      } catch (error) {
        console.error(`One-click unsubscribe failed for ${senderEmail}:`, error.message);
      }
    }

    // If we have an HTTPS URL but no one-click, return it for manual action
    if (httpsUrl) {
      return {
        success: false,
        method: 'manual',
        url: httpsUrl,
        message: 'Manual unsubscribe required - click the link'
      };
    }

    // Try mailto as last resort
    if (mailtoUrl) {
      // We can't send emails automatically, so flag for manual
      return {
        success: false,
        method: 'mailto',
        url: mailtoUrl,
        message: 'Email-based unsubscribe - manual action required'
      };
    }

    return { success: false, method: 'none', message: 'Unsubscribe failed' };
  }

  async deleteEmails(messageIds) {
    // Use batchModify to move to trash (not permanent delete)
    const batchSize = 100;
    let deleted = 0;

    for (let i = 0; i < messageIds.length; i += batchSize) {
      const batch = messageIds.slice(i, i + batchSize);

      try {
        await this.gmail.users.messages.batchModify({
          userId: 'me',
          requestBody: {
            ids: batch,
            addLabelIds: ['TRASH']
          }
        });
        deleted += batch.length;
      } catch (error) {
        console.error('Batch delete error:', error.message);
        // Continue with remaining batches
      }
    }

    return deleted;
  }

  async restoreEmails(messageIds) {
    // Remove from trash
    const batchSize = 100;
    let restored = 0;

    for (let i = 0; i < messageIds.length; i += batchSize) {
      const batch = messageIds.slice(i, i + batchSize);

      try {
        await this.gmail.users.messages.batchModify({
          userId: 'me',
          requestBody: {
            ids: batch,
            removeLabelIds: ['TRASH']
          }
        });
        restored += batch.length;
      } catch (error) {
        console.error('Batch restore error:', error.message);
      }
    }

    return restored;
  }
}

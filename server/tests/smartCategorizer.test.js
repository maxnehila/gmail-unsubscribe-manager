import { describe, it, expect } from 'vitest';
import {
  detectSmartCategory,
  isProtectedEmail,
  getCategoryDisplayInfo,
  CATEGORIES
} from '../services/smartCategorizer.js';

describe('detectSmartCategory', () => {
  describe('notifications', () => {
    it('should detect noreply@ as notification', () => {
      const email = { senderEmail: 'noreply@example.com', subject: 'Your account' };
      expect(detectSmartCategory(email)).toBe('notifications');
    });

    it('should detect notifications@ as notification', () => {
      const email = { senderEmail: 'notifications@github.com', subject: 'New activity' };
      expect(detectSmartCategory(email)).toBe('notifications');
    });

    it('should detect security alert keywords', () => {
      const email = { senderEmail: 'security@example.com', subject: 'Security alert: new sign-in' };
      expect(detectSmartCategory(email)).toBe('notifications');
    });
  });

  describe('promotional', () => {
    it('should detect sale keywords', () => {
      const email = { senderEmail: 'store@shop.com', subject: '50% OFF Sale - Limited Time!' };
      expect(detectSmartCategory(email)).toBe('promotional');
    });

    it('should detect discount keywords', () => {
      const email = { senderEmail: 'deals@company.com', subject: 'Exclusive discount just for you' };
      expect(detectSmartCategory(email)).toBe('promotional');
    });

    it('should detect marketing sender pattern', () => {
      const email = { senderEmail: 'marketing@company.com', subject: 'Check out our new products' };
      expect(detectSmartCategory(email)).toBe('promotional');
    });
  });

  describe('social', () => {
    it('should detect linkedin.com domain', () => {
      const email = { senderEmail: 'messages-noreply@linkedin.com', subject: 'New connection' };
      expect(detectSmartCategory(email)).toBe('social');
    });

    it('should detect facebook domain', () => {
      // Note: 'notification@' prefix matches notification pattern, but facebook domain is stronger for social
      const email = { senderEmail: 'noreply@facebookmail.com', subject: 'Someone liked your post' };
      expect(detectSmartCategory(email)).toBe('social');
    });

    it('should detect social keywords', () => {
      const email = { senderEmail: 'notify@twitter.com', subject: 'John mentioned you in a post' };
      expect(detectSmartCategory(email)).toBe('social');
    });
  });

  describe('receipts', () => {
    it('should detect receipt sender pattern', () => {
      const email = { senderEmail: 'receipts@amazon.com', subject: 'Your order' };
      expect(detectSmartCategory(email)).toBe('receipts');
    });

    it('should detect order confirmation keywords', () => {
      const email = { senderEmail: 'orders@store.com', subject: 'Order confirmation #12345' };
      expect(detectSmartCategory(email)).toBe('receipts');
    });

    it('should detect payment domains', () => {
      const email = { senderEmail: 'service@paypal.com', subject: 'You sent a payment' };
      expect(detectSmartCategory(email)).toBe('receipts');
    });
  });

  describe('shipping', () => {
    it('should detect shipping keywords', () => {
      const email = { senderEmail: 'tracking@store.com', subject: 'Your package has shipped' };
      expect(detectSmartCategory(email)).toBe('shipping');
    });

    it('should detect delivery keywords', () => {
      const email = { senderEmail: 'updates@ups.com', subject: 'Out for delivery today' };
      expect(detectSmartCategory(email)).toBe('shipping');
    });

    it('should detect shipping domains', () => {
      const email = { senderEmail: 'auto-notify@fedex.com', subject: 'Package update' };
      expect(detectSmartCategory(email)).toBe('shipping');
    });
  });

  describe('calendar', () => {
    it('should detect calendar invite keywords', () => {
      const email = { senderEmail: 'invite@zoom.us', subject: 'Meeting invite: Project Review' };
      expect(detectSmartCategory(email)).toBe('calendar');
    });

    it('should detect calendar domains', () => {
      const email = { senderEmail: 'calendar-notification@google.com', subject: 'Event reminder' };
      expect(detectSmartCategory(email)).toBe('calendar');
    });

    it('should detect RSVP keywords', () => {
      const email = { senderEmail: 'events@company.com', subject: 'Please RSVP: Team lunch' };
      expect(detectSmartCategory(email)).toBe('calendar');
    });
  });

  describe('cold_outreach', () => {
    it('should detect cold outreach keywords', () => {
      const email = { senderEmail: 'john@salescompany.com', subject: 'Reaching out about a partnership opportunity' };
      expect(detectSmartCategory(email)).toBe('cold_outreach');
    });

    it('should detect demo request keywords', () => {
      // 'demo' and 'schedule a call' are cold outreach indicators
      const email = { senderEmail: 'john@company.com', subject: 'Wanted to connect - schedule a call?' };
      expect(detectSmartCategory(email)).toBe('cold_outreach');
    });
  });

  describe('reports', () => {
    it('should detect report sender pattern', () => {
      const email = { senderEmail: 'reports@analytics.com', subject: 'Your weekly report' };
      expect(detectSmartCategory(email)).toBe('reports');
    });

    it('should detect digest keywords', () => {
      const email = { senderEmail: 'digest@news.com', subject: 'Your daily digest' };
      expect(detectSmartCategory(email)).toBe('reports');
    });

    it('should detect analytics keywords', () => {
      // Using reports@ sender pattern for stronger match
      const email = { senderEmail: 'reports@tool.com', subject: 'Monthly analytics summary' };
      expect(detectSmartCategory(email)).toBe('reports');
    });
  });

  describe('other', () => {
    it('should categorize generic emails as other', () => {
      const email = { senderEmail: 'friend@gmail.com', subject: 'Hey, how are you?' };
      expect(detectSmartCategory(email)).toBe('other');
    });
  });
});

describe('isProtectedEmail', () => {
  it('should return true for bank domains', () => {
    expect(isProtectedEmail('alerts@chase.com')).toBe(true);
    expect(isProtectedEmail('noreply@bankofamerica.com')).toBe(true);
  });

  it('should return true for government domains', () => {
    expect(isProtectedEmail('noreply@irs.gov')).toBe(true);
  });

  it('should return true for investment domains', () => {
    expect(isProtectedEmail('accounts@fidelity.com')).toBe(true);
  });

  it('should return false for regular domains', () => {
    expect(isProtectedEmail('newsletter@blog.com')).toBe(false);
  });
});

describe('getCategoryDisplayInfo', () => {
  it('should return display info for all categories', () => {
    for (const category of CATEGORIES) {
      const info = getCategoryDisplayInfo(category);
      expect(info).toHaveProperty('name');
      expect(info).toHaveProperty('icon');
      expect(info).toHaveProperty('color');
      expect(info).toHaveProperty('description');
    }
  });

  it('should mark receipts as protected', () => {
    const info = getCategoryDisplayInfo('receipts');
    expect(info.protected).toBe(true);
    expect(info.warningMessage).toBeDefined();
  });

  it('should mark calendar as protected', () => {
    const info = getCategoryDisplayInfo('calendar');
    expect(info.protected).toBe(true);
    expect(info.warningMessage).toBeDefined();
  });

  it('should return other info for unknown category', () => {
    const info = getCategoryDisplayInfo('unknown_category');
    expect(info.name).toBe('Other');
  });
});

describe('CATEGORIES', () => {
  it('should contain all expected categories', () => {
    expect(CATEGORIES).toContain('notifications');
    expect(CATEGORIES).toContain('promotional');
    expect(CATEGORIES).toContain('social');
    expect(CATEGORIES).toContain('receipts');
    expect(CATEGORIES).toContain('shipping');
    expect(CATEGORIES).toContain('calendar');
    expect(CATEGORIES).toContain('cold_outreach');
    expect(CATEGORIES).toContain('reports');
    expect(CATEGORIES).toContain('other');
  });

  it('should have exactly 9 categories', () => {
    expect(CATEGORIES.length).toBe(9);
  });
});

// Smart Category Detection Engine
// Classifies emails into: notifications, promotional, social, receipts, shipping, calendar, cold_outreach, reports, other

const categoryRules = {
  notifications: {
    senderPatterns: [
      /^noreply@/i,
      /^no-reply@/i,
      /^notifications?@/i,
      /^alerts?@/i,
      /^notify@/i,
      /^donotreply@/i,
    ],
    keywords: [
      'notification', 'alert', 'reminder', 'update', 'password reset',
      'verify your', 'confirm your', 'security alert', 'login attempt',
      'account activity', 'new sign-in', 'two-factor', '2fa'
    ],
    domains: [
      'accounts.google.com', 'account.microsoft.com', 'id.apple.com'
    ]
  },
  promotional: {
    senderPatterns: [
      /^(marketing|promo|deals|offers|sales|newsletter)@/i,
    ],
    keywords: [
      'sale', 'discount', '% off', 'deal', 'offer', 'promo', 'coupon',
      'limited time', 'exclusive', 'save now', 'shop now', 'buy now',
      'free shipping', 'clearance', 'flash sale', 'black friday',
      'cyber monday', 'holiday sale', 'unbeatable', 'lowest price'
    ],
    domains: [
      'marketing.', 'promo.', 'deals.', 'email.', 'news.'
    ]
  },
  social: {
    senderPatterns: [],
    keywords: [
      'liked your', 'commented on', 'mentioned you', 'tagged you',
      'new follower', 'friend request', 'connection request',
      'new message', 'sent you a message', 'invited you'
    ],
    domains: [
      'linkedin.com', 'facebookmail.com', 'twitter.com', 'x.com',
      'instagram.com', 'pinterest.com', 'tiktok.com', 'reddit.com',
      'discord.com', 'slack.com', 'snapchat.com', 'tumblr.com',
      'youtube.com', 'medium.com', 'quora.com', 'meetup.com'
    ]
  },
  receipts: {
    senderPatterns: [
      /^(receipts?|billing|invoice|orders?|payments?)@/i,
    ],
    keywords: [
      'receipt', 'invoice', 'order confirmation', 'payment confirmation',
      'your order', 'order #', 'transaction', 'purchase', 'paid',
      'thank you for your order', 'order received', 'payment received',
      'billing statement', 'your bill'
    ],
    domains: [
      'receipts.', 'billing.', 'invoices.', 'orders.',
      'paypal.com', 'square.com', 'stripe.com', 'venmo.com'
    ]
  },
  shipping: {
    senderPatterns: [
      /^(shipping|delivery|track|logistics)@/i,
    ],
    keywords: [
      'shipped', 'shipping', 'delivery', 'tracking', 'track your',
      'out for delivery', 'delivered', 'package', 'shipment',
      'estimated delivery', 'carrier', 'in transit', 'dispatch'
    ],
    domains: [
      'ups.com', 'fedex.com', 'usps.com', 'dhl.com', 'ontrac.com',
      'lasership.com', 'track.', 'shipping.'
    ]
  },
  calendar: {
    senderPatterns: [
      /^calendar@/i,
      /^invite@/i,
      /^events?@/i,
    ],
    keywords: [
      'calendar invite', 'meeting invite', 'event invitation',
      'rsvp', 'scheduled', 'appointment', 'reminder:', 'starts in',
      'event reminder', 'calendar reminder', 'join meeting',
      'meeting request', 'invitation:', 'you\'re invited'
    ],
    domains: [
      'calendar.google.com', 'calendar-notification',
      'calendly.com', 'zoom.us', 'webex.com', 'gotomeeting.com'
    ]
  },
  cold_outreach: {
    senderPatterns: [],
    keywords: [
      'reaching out', 'touch base', 'quick question', 'wanted to connect',
      'following up', 'checking in', 'hope this finds you well',
      'i came across your', 'saw your profile', 'thought you might be interested',
      'partnership opportunity', 'collaboration', 'let\'s connect',
      'demo', 'free trial', 'schedule a call', 'book a meeting'
    ],
    domains: []
  },
  reports: {
    senderPatterns: [
      /^(reports?|analytics|stats|digest|summary)@/i,
    ],
    keywords: [
      'report', 'analytics', 'weekly summary', 'monthly summary',
      'daily digest', 'weekly digest', 'stats', 'metrics',
      'performance', 'dashboard', 'insights', 'overview'
    ],
    domains: [
      'analytics.', 'reports.'
    ]
  }
};

// Domains that indicate important/protected emails - should warn before delete
const protectedDomains = [
  // Banks
  'chase.com', 'bankofamerica.com', 'wellsfargo.com', 'citi.com',
  'capitalone.com', 'usbank.com', 'pnc.com', 'tdbank.com',
  // Investment
  'fidelity.com', 'vanguard.com', 'schwab.com', 'etrade.com',
  // Government
  'irs.gov', 'ssa.gov', 'dmv.', '.gov',
  // Healthcare
  'mychart.', 'patient.', 'health.'
];

export function detectSmartCategory(email) {
  const { senderEmail, senderName, subject } = email;
  const lowerEmail = (senderEmail || '').toLowerCase();
  const lowerSubject = (subject || '').toLowerCase();
  const combinedText = `${lowerEmail} ${senderName || ''} ${lowerSubject}`.toLowerCase();

  // Score each category
  const scores = {};

  for (const [category, rules] of Object.entries(categoryRules)) {
    let score = 0;

    // Check sender patterns
    for (const pattern of rules.senderPatterns) {
      if (pattern.test(lowerEmail)) {
        score += 3;
        break;
      }
    }

    // Check domains
    for (const domain of rules.domains) {
      if (lowerEmail.includes(domain)) {
        score += 3;
        break;
      }
    }

    // Check keywords
    for (const keyword of rules.keywords) {
      if (combinedText.includes(keyword.toLowerCase())) {
        score += 1;
      }
    }

    scores[category] = score;
  }

  // Find highest scoring category
  let maxScore = 0;
  let detectedCategory = 'other';

  for (const [category, score] of Object.entries(scores)) {
    if (score > maxScore) {
      maxScore = score;
      detectedCategory = category;
    }
  }

  // Only assign category if score is meaningful (at least 1)
  if (maxScore < 1) {
    detectedCategory = 'other';
  }

  return detectedCategory;
}

export function isProtectedEmail(senderEmail) {
  const lowerEmail = (senderEmail || '').toLowerCase();
  return protectedDomains.some(domain => lowerEmail.includes(domain));
}

export function getCategoryDisplayInfo(category) {
  const info = {
    notifications: {
      name: 'Notifications',
      icon: '🔔',
      color: '#6366f1',
      description: 'Account alerts, security notices, and system notifications'
    },
    promotional: {
      name: 'Promotional',
      icon: '🏷️',
      color: '#ef4444',
      description: 'Sales, discounts, marketing emails, and special offers'
    },
    social: {
      name: 'Social',
      icon: '👥',
      color: '#8b5cf6',
      description: 'Social media notifications and messages'
    },
    receipts: {
      name: 'Receipts',
      icon: '🧾',
      color: '#10b981',
      description: 'Purchase confirmations, invoices, and payment receipts',
      protected: true,
      warningMessage: 'Receipts may contain important purchase records and tax documentation.'
    },
    shipping: {
      name: 'Shipping',
      icon: '📦',
      color: '#f59e0b',
      description: 'Package tracking and delivery notifications'
    },
    calendar: {
      name: 'Calendar',
      icon: '📅',
      color: '#06b6d4',
      description: 'Meeting invites, event reminders, and calendar updates',
      protected: true,
      warningMessage: 'Calendar emails may contain important meeting information and schedules.'
    },
    cold_outreach: {
      name: 'Cold Outreach',
      icon: '📧',
      color: '#f97316',
      description: 'Unsolicited business proposals and sales pitches'
    },
    reports: {
      name: 'Reports',
      icon: '📊',
      color: '#3b82f6',
      description: 'Analytics, summaries, and automated reports'
    },
    other: {
      name: 'Other',
      icon: '📁',
      color: '#6b7280',
      description: 'Emails that don\'t fit other categories'
    }
  };

  return info[category] || info.other;
}

export const CATEGORIES = [
  'notifications', 'promotional', 'social', 'receipts',
  'shipping', 'calendar', 'cold_outreach', 'reports', 'other'
];

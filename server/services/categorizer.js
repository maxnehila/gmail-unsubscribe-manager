// Protected domains that should be flagged
const protectedDomains = [
  // Banks
  'chase.com', 'bankofamerica.com', 'wellsfargo.com', 'citi.com', 'usbank.com',
  'capitalone.com', 'pnc.com', 'tdbank.com', 'regions.com', 'suntrust.com',
  // Payments
  'paypal.com', 'venmo.com', 'stripe.com', 'square.com', 'zelle.com',
  'cash.app', 'wise.com', 'revolut.com',
  // Government
  'irs.gov', 'ssa.gov', 'usa.gov', 'dmv.gov',
  // Investment
  'fidelity.com', 'vanguard.com', 'schwab.com', 'etrade.com', 'robinhood.com',
  // Insurance
  'geico.com', 'statefarm.com', 'progressive.com', 'allstate.com'
];

// Social media domains
const socialDomains = [
  'facebook.com', 'facebookmail.com', 'twitter.com', 'x.com', 'linkedin.com',
  'instagram.com', 'tiktok.com', 'pinterest.com', 'reddit.com', 'discord.com',
  'snapchat.com', 'youtube.com'
];

export function categorize(senderEmail, senderName, subjects = []) {
  const email = senderEmail.toLowerCase();
  const name = (senderName || '').toLowerCase();
  const subjectText = subjects.join(' ').toLowerCase();

  // Check if protected
  const isProtected = protectedDomains.some(d => email.includes(d));

  // Determine category
  let category = 'other';

  // Finance
  if (
    protectedDomains.slice(0, 10).some(d => email.includes(d)) ||
    /bank|statement|account|transaction|payment|invoice/.test(name + subjectText)
  ) {
    category = 'finance';
  }
  // Social
  else if (socialDomains.some(d => email.includes(d))) {
    category = 'social';
  }
  // Transactional
  else if (/order|receipt|shipping|delivery|confirmation|shipped|tracking/.test(subjectText)) {
    category = 'transactional';
  }
  // Newsletter
  else if (/newsletter|digest|weekly|daily|roundup|update/.test(name + subjectText)) {
    category = 'newsletter';
  }
  // Marketing
  else if (/sale|discount|offer|promo|deal|%\s*off|limited\s*time|exclusive/.test(subjectText)) {
    category = 'marketing';
  }

  return { category, isProtected };
}

export function calculateFrequency(firstDate, lastDate, count) {
  if (count < 2) return 'sporadic';

  const first = new Date(firstDate);
  const last = new Date(lastDate);
  const daysBetween = Math.max(1, (last - first) / (1000 * 60 * 60 * 24));
  const emailsPerDay = count / daysBetween;

  if (emailsPerDay >= 0.8) return 'daily';
  if (emailsPerDay >= 0.2) return 'weekly';
  if (emailsPerDay >= 0.03) return 'monthly';
  return 'sporadic';
}

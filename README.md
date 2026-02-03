# Gmail Unsubscribe Manager

A local-first web app that connects to Gmail, scans for subscription/marketing emails, displays them in a table with stats, and lets you selectively unsubscribe and bulk-delete unwanted senders.

## Quick Start

### 1. Set up Google Cloud OAuth

1. Go to https://console.cloud.google.com
2. Create new project: "Gmail Unsubscribe Manager"
3. Enable Gmail API: APIs & Services → Library → Gmail API → Enable
4. Configure OAuth consent screen:
   - User type: External
   - App name: Gmail Unsubscribe Manager
   - Scopes: gmail.readonly, gmail.modify
   - Test users: Add your email
5. Create credentials:
   - APIs & Services → Credentials → Create Credentials → OAuth client ID
   - Application type: Web application
   - Authorized redirect URIs: `http://localhost:3001/auth/callback`
6. Copy Client ID and Client Secret

### 2. Configure the app

```bash
cd gmail-unsubscribe-manager
cp .env.example .env
```

Edit `.env` and add your credentials:
```
GOOGLE_CLIENT_ID=your-client-id
GOOGLE_CLIENT_SECRET=your-client-secret
```

### 3. Install and run

```bash
npm install
npm run dev
```

The app will be available at http://localhost:5173

## Features

### Subscription Manager
- **Gmail OAuth**: Secure connection to your Gmail account
- **Inbox Scanner**: Scan emails with time range options (30 days, 6 months, 1 year, all time)
- **Subscription Detection**: Identifies senders via List-Unsubscribe headers and recurring patterns
- **Category Classification**: Auto-categorizes as marketing, newsletter, transactional, social, finance, or other
- **Protected Senders**: Flags important senders (banks, payment processors) with warnings
- **Bulk Actions**: Keep, unsubscribe, or unsubscribe + delete selected senders
- **One-Click Unsubscribe**: Automatically unsubscribes via List-Unsubscribe headers when supported
- **Safe Deletion**: Moves emails to Trash (not permanent delete) with 30-second undo
- **CSV Export**: Download your subscription data

### Smart Categories (NEW)
Automatically classify all your emails into smart categories for bulk cleanup:

**Categories:**
- **Notifications** - Account alerts, security notices, system notifications (noreply@, alerts@)
- **Promotional** - Sales, discounts, marketing emails (sale, discount, % off keywords)
- **Social** - Social media notifications (LinkedIn, Facebook, Twitter, etc.)
- **Receipts** - Purchase confirmations, invoices, payment receipts (protected category)
- **Shipping** - Package tracking, delivery notifications (UPS, FedEx, USPS)
- **Calendar** - Meeting invites, event reminders (protected category)
- **Cold Outreach** - Unsolicited sales pitches, partnership requests
- **Reports** - Analytics, summaries, automated reports
- **Other** - Emails that don't fit other categories

**Bulk Actions per Category:**
- Archive All / Delete All
- Archive/Delete older than X days
- Archive/Delete unread only
- Time filter: 30 days, 6 months, 1 year, all time

**Safety Features:**
- Receipts and Calendar categories show warning before delete
- Protected senders (banks, government) require explicit confirmation
- All deletions go to Trash (not permanent)

### Sender Audit (NEW)
Analyze ALL senders in your inbox with engagement metrics:

**Metrics per Sender:**
- **Total Emails**: Count of emails from this sender
- **Reply Rate**: Percentage of emails you replied to
- **Read Rate**: Percentage of emails you opened
- **Engagement Score**: High (>50% reply or >80% read), Medium (>0% reply or >30% read), Low (otherwise)
- **Storage Used**: Total size of emails from sender

**Expandable Sender Details:**
- First email date
- Total replies sent
- 3 recent email previews
- Action buttons: Keep All, Delete All, Delete Older Than X, Delete Unread, Block Sender

**Filters:**
- All Senders
- Non-Subscription Only (excludes newsletters)
- Never Replied (0% reply rate)
- Low Engagement (<10% read and 0% reply)
- Inactive (no email in 6+ months)
- High Volume (>50 emails)

**Bulk Actions:**
- Delete All Emails From Selected Senders
- Block Selected Senders (adds to Gmail spam filter)

**Insights Panel:**
- Senders you never replied to (count + total emails)
- Senders with 0% read rate
- Inactive senders
- Low engagement senders
- High volume senders

## Tech Stack

- **Frontend**: React (Vite)
- **Backend**: Node.js (Express)
- **API**: Gmail API + OAuth 2.0
- **Storage**: In-memory only (no database)
- **Testing**: Vitest

## Project Structure

```
gmail-unsubscribe-manager/
├── client/                 # React frontend
│   ├── src/
│   │   ├── components/     # UI components
│   │   │   ├── CategoriesTab.jsx    # Smart categories view
│   │   │   ├── CategoryDetail.jsx   # Category email list
│   │   │   ├── SenderAuditTab.jsx   # Sender audit view
│   │   │   ├── SenderInsights.jsx   # Sender insights panel
│   │   │   └── ...
│   │   ├── hooks/          # React hooks
│   │   ├── services/       # API client
│   │   ├── App.jsx
│   │   └── App.css
│   └── package.json
├── server/                 # Express backend
│   ├── routes/
│   │   ├── categories.js   # Smart categories API
│   │   ├── senders.js      # Sender audit API
│   │   └── ...
│   ├── services/
│   │   ├── smartCategorizer.js    # Category detection engine
│   │   ├── categoryScanner.js     # Email scanning for categories
│   │   ├── senderAnalyzer.js      # Sender engagement analysis
│   │   └── ...
│   ├── tests/              # Unit tests
│   └── package.json
├── .env.example
└── package.json            # Workspace root
```

## API Endpoints

### Authentication
```
POST   /auth/google          → Initiate OAuth
GET    /auth/callback        → OAuth callback
POST   /auth/disconnect      → Clear tokens
```

### Subscription Scanner
```
POST   /scan/start           → Start inbox scan
GET    /scan/progress        → Get scan progress
POST   /scan/cancel          → Cancel scan
GET    /subscriptions        → Get detected subscriptions
POST   /subscriptions/keep   → Mark senders as protected
POST   /subscriptions/unsubscribe → Unsubscribe from senders
```

### Email Actions
```
POST   /emails/delete        → Delete emails (move to trash)
POST   /emails/restore       → Restore deleted emails (undo)
```

### Smart Categories
```
POST   /categories/scan           → Start category scan
GET    /categories/scan/progress  → Get scan progress
POST   /categories/scan/cancel    → Cancel scan
GET    /categories/stats          → Get all category stats
GET    /categories/:category      → Get emails in category
POST   /categories/:category/archive → Archive emails
POST   /categories/:category/delete  → Delete emails (trash)
```

### Sender Audit
```
POST   /senders/scan              → Start sender audit scan
GET    /senders/scan/progress     → Get scan progress
POST   /senders/scan/cancel       → Cancel scan
GET    /senders                   → Get all senders (with filter, sort, search)
GET    /senders/insights          → Get sender insights summary
GET    /senders/:email            → Get single sender details
GET    /senders/:email/emails     → Get emails from sender
POST   /senders/delete            → Delete emails from senders
POST   /senders/block             → Block senders (add to spam filter)
```

### Other
```
GET    /stats                → Get dashboard stats
GET    /export/csv           → Download CSV export
```

## Running Tests

```bash
# Run tests
npm run test -w server

# Run tests with coverage
npm run test:coverage -w server
```

## Security Notes

- Tokens are stored in memory only (cleared on server restart)
- No email content is stored, only metadata
- Emails are moved to Trash, never permanently deleted
- Protected senders require explicit confirmation
- Receipts and Calendar categories have safety warnings

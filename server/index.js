import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.js';
import scanRoutes from './routes/scan.js';
import fullScanRoutes from './routes/fullScan.js';
import subscriptionRoutes from './routes/subscriptions.js';
import emailRoutes from './routes/emails.js';
import categoryRoutes from './routes/categories.js';
import senderRoutes from './routes/senders.js';
import inboxRoutes from './routes/inbox.js';
import dashboardRoutes from './routes/dashboard.js';

dotenv.config({ path: '../.env' });

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true
}));
app.use(express.json());

// In-memory storage
export const store = {
  tokens: null,
  userEmail: null,
  subscriptions: [],
  scanProgress: null,
  deletedMessageIds: [],
  deletedAt: null,
  unsubscribeStatuses: new Map(),
  categories: {
    emailsByCategory: {},
    stats: {},
    scanProgress: null
  },
  fullScan: {
    progress: null,
    results: null,
    lastScanTime: null,
    timeRange: null
  }
};

// Routes
app.use('/auth', authRoutes);
app.use('/scan', scanRoutes);
app.use('/scan/full', fullScanRoutes);
app.use('/subscriptions', subscriptionRoutes);
app.use('/emails', emailRoutes);
app.use('/categories', categoryRoutes);
app.use('/senders', senderRoutes);
app.use('/inbox', inboxRoutes);
app.use('/dashboard', dashboardRoutes);

// Stats endpoint
app.get('/stats', (req, res) => {
  const subs = store.subscriptions;
  const totalEmails = subs.reduce((sum, s) => sum + s.emailCount, 0);
  const totalStorage = subs.reduce((sum, s) => sum + s.storageSizeBytes, 0);

  res.json({
    subscriptionCount: subs.length,
    totalEmails,
    uniqueSenders: subs.length,
    storageUsed: totalStorage
  });
});

// Export CSV - Comprehensive export with all data
app.get('/export/csv', (req, res) => {
  const { generateExportData, exportDataToCsv } = require('./services/DashboardService.js');

  try {
    const sections = generateExportData(store);
    const csv = exportDataToCsv(sections);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=gmail-manager-export.csv');
    res.send(csv);
  } catch (error) {
    // Fallback to simple export if comprehensive export fails
    const subs = store.subscriptions;
    const headers = ['Sender Email', 'Sender Name', 'Email Count', 'First Email', 'Last Email', 'Frequency', 'Storage (bytes)', 'Category', 'Unsubscribe Method'];
    const rows = subs.map(s => [
      s.senderEmail,
      s.senderName,
      s.emailCount,
      s.firstEmailDate,
      s.lastEmailDate,
      s.frequency,
      s.storageSizeBytes,
      s.category,
      s.unsubscribeMethod
    ]);

    const csv = [headers.join(','), ...rows.map(r => r.map(v => `"${v}"`).join(','))].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=subscriptions.csv');
    res.send(csv);
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

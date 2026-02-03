import { Router } from 'express';
import { createOAuth2Client, getUserEmail } from '../services/gmail.js';
import { store } from '../index.js';

const router = Router();

// Initiate OAuth
router.post('/google', (req, res) => {
  const oauth2Client = createOAuth2Client();

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.modify'
    ],
    prompt: 'consent'
  });

  res.json({ authUrl });
});

// OAuth callback
router.get('/callback', async (req, res) => {
  const { code } = req.query;

  if (!code) {
    return res.redirect(`${process.env.CLIENT_URL || 'http://localhost:5173'}?error=no_code`);
  }

  try {
    const oauth2Client = createOAuth2Client();
    const { tokens } = await oauth2Client.getToken(code);

    store.tokens = tokens;
    store.userEmail = await getUserEmail(tokens);

    // Redirect back to client
    res.redirect(`${process.env.CLIENT_URL || 'http://localhost:5173'}?auth=success`);
  } catch (error) {
    console.error('OAuth error:', error);
    res.redirect(`${process.env.CLIENT_URL || 'http://localhost:5173'}?error=auth_failed`);
  }
});

// Check auth status
router.get('/status', (req, res) => {
  res.json({
    authenticated: !!store.tokens,
    email: store.userEmail
  });
});

// Disconnect
router.post('/disconnect', (req, res) => {
  store.tokens = null;
  store.userEmail = null;
  store.subscriptions = [];
  store.scanProgress = null;
  store.deletedMessageIds = [];
  store.unsubscribeStatuses.clear();

  res.json({ success: true });
});

export default router;

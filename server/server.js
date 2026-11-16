import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { createTransporter, getCleanEmailPass, sendOTP, verifyOTP } from './auth.js';
import { createSession, deleteSession, findSession, saveBirthdayContent } from './storage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

// Default trusted origins including Firebase Hosting and local dev
const DEFAULT_ORIGINS = [
  'https://annu-birthday-project.web.app',
  'https://annu-birthday-project.firebaseapp.com',
  'https://amuu-birthday.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5173',
];

const CUSTOM_ORIGINS = (process.env.CLIENT_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const ALLOWED_ORIGINS = Array.from(new Set([...DEFAULT_ORIGINS, ...CUSTOM_ORIGINS]));
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const CONTENT_PHASES = new Set(['phase2', 'phase3', 'phase4', 'phase5', 'phase6']);

if (!ADMIN_PASSWORD && process.env.NODE_ENV === 'production') {
  console.warn('⚠️ ADMIN_PASSWORD is not set. Admin authentication endpoints will return 503.');
}

// Middleware
app.use(cors({
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    const normalizedOrigin = origin.replace(/\/+$/, '');
    if (ALLOWED_ORIGINS.includes(normalizedOrigin) || process.env.NODE_ENV !== 'production') {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} is not allowed by CORS.`));
  },
  credentials: true,
}));

app.use(express.json({ limit: '2mb' }));

const isSameSecret = (candidate, expected) => {
  if (!candidate || !expected) return false;
  const candidateHash = createHash('sha256').update(candidate).digest();
  const expectedHash = createHash('sha256').update(expected).digest();
  return timingSafeEqual(candidateHash, expectedHash);
};

const issueSession = async (email, role) => {
  const token = randomBytes(32).toString('hex');
  await createSession({ token, email, role, expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
};

const getAuthorizedSession = async (req, role) => {
  const authorization = req.get('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token) return null;

  const session = await findSession(token);
  return session?.role === role ? { ...session, token } : null;
};

const asyncRoute = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

// Authentication Routes
app.post('/api/auth/request-otp', asyncRoute(async (req, res) => {
  const { email } = req.body || {};

  if (typeof email !== 'string' || !email.includes('@')) {
    return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const result = await sendOTP(normalizedEmail);
  
  if (result.success) {
    res.json(result);
  } else {
    res.status(500).json(result);
  }
}));

// Test email configuration endpoint
app.get('/api/auth/test-email', asyncRoute(async (req, res) => {
  const hasUser = Boolean(process.env.EMAIL_USER);
  const hasPass = Boolean(getCleanEmailPass());

  if (!hasUser || !hasPass) {
    return res.json({
      success: false,
      configured: false,
      message: 'Email credentials not fully configured. Running in development/demo mode.',
      instruction: 'To enable email delivery, set EMAIL_USER and EMAIL_PASS in your environment settings.'
    });
  }

  try {
    const transporter = createTransporter();
    await transporter.verify();

    res.json({
      success: true,
      configured: true,
      message: 'Email configuration is valid! ✅',
      email: process.env.EMAIL_USER
    });
  } catch (error) {
    console.error('Email configuration check failed:', error.message);
    res.status(500).json({
      success: false,
      configured: true,
      message: `Email configuration error: ${error.message}`,
      instruction: 'Please check your EMAIL_USER and EMAIL_PASS. For Gmail, generate an App Password at https://myaccount.google.com/apppasswords.'
    });
  }
}));

app.post('/api/auth/verify-otp', asyncRoute(async (req, res) => {
  const { email, otp } = req.body || {};

  if (typeof email !== 'string' || typeof otp !== 'string' || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({ success: false, message: 'Valid email and 6-digit OTP are required.' });
  }

  const result = await verifyOTP(email.trim().toLowerCase(), otp);

  if (result.success) {
    const sessionToken = await issueSession(email.trim().toLowerCase(), 'user');
    res.json({
      success: true,
      message: 'Login successful!',
      token: sessionToken,
      email: email.trim().toLowerCase(),
    });
  } else {
    res.status(401).json(result);
  }
}));

app.post('/api/auth/verify-session', asyncRoute(async (req, res) => {
  const token = req.body?.token;
  const session = token ? await findSession(token) : await getAuthorizedSession(req, 'user');
  if (!session || session.role !== 'user') {
    return res.status(401).json({ success: false, message: 'Invalid or expired session.' });
  }
  return res.json({ success: true, email: session.email });
}));

app.post('/api/auth/logout', asyncRoute(async (req, res) => {
  const token = req.body?.token || (req.get('authorization') || '').replace(/^Bearer /, '');
  if (token) await deleteSession(token);
  return res.json({ success: true, message: 'Logged out successfully.' });
}));

app.post('/api/admin/login', asyncRoute(async (req, res) => {
  if (!ADMIN_PASSWORD) {
    return res.status(503).json({ success: false, message: 'Admin login is not configured on the server.' });
  }

  const password = req.body?.password;
  if (typeof password !== 'string' || !isSameSecret(password, ADMIN_PASSWORD)) {
    return res.status(401).json({ success: false, message: 'Incorrect password.' });
  }

  const token = await issueSession('admin', 'admin');
  return res.json({ success: true, token });
}));

app.post('/api/admin/verify-session', asyncRoute(async (req, res) => {
  const session = await getAuthorizedSession(req, 'admin');
  if (!session) return res.status(401).json({ success: false, message: 'Invalid or expired admin session.' });
  return res.json({ success: true });
}));

app.post('/api/admin/logout', asyncRoute(async (req, res) => {
  const session = await getAuthorizedSession(req, 'admin');
  if (session) await deleteSession(session.token);
  return res.json({ success: true });
}));

app.put('/api/admin/content/:phaseId', asyncRoute(async (req, res) => {
  const session = await getAuthorizedSession(req, 'admin');
  if (!session) return res.status(401).json({ success: false, message: 'Admin authentication required.' });
  if (!CONTENT_PHASES.has(req.params.phaseId)) {
    return res.status(404).json({ success: false, message: 'Content phase not found.' });
  }
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ success: false, message: 'Content must be a JSON object.' });
  }

  await saveBirthdayContent(req.params.phaseId, req.body);
  return res.json({ success: true });
}));

// API Routes
app.get('/api/message', (req, res) => {
  res.json({
    title: 'To My Amazing Girlfriend',
    messages: [
      'You light up my world every single day. Today, we celebrate you! 🎉',
      'Wishing you the happiest of birthdays filled with love, laughter, and all your favorite things.',
      'Thank you for being you! 💕'
    ],
    hearts: '💖💖💖'
  });
});

app.get('/api/birthday-info', (req, res) => {
  res.json({
    title: 'Happy Birthday!',
    subtitle: 'Click to open your surprise',
    icon: '🎂'
  });
});

// Error handling middleware
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  console.error('Request failed:', error.message);
  return res.status(500).json({ success: false, message: 'Unexpected server error: ' + error.message });
});

// Serve static files from React app in production when hosted as single server
if (process.env.NODE_ENV === 'production' && !process.env.VERCEL) {
  app.use(express.static(path.join(__dirname, '../client/dist')));
  
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/dist/index.html'));
  });
}

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`🎉 Server running on http://localhost:${PORT}`);
    
    // Show email configuration status
    const hasConfig = Boolean(process.env.EMAIL_USER && getCleanEmailPass());
    if (!hasConfig) {
      console.log('💡 Development/Demo Mode: Email not configured.');
      console.log('   OTPs will be logged to console.');
      console.log('   To enable email, set EMAIL_USER and EMAIL_PASS in server/.env\n');
    } else {
      console.log(`✅ Email configured for: ${process.env.EMAIL_USER}`);
      console.log('   OTPs will be delivered via email\n');
    }
  });
}

export default app;

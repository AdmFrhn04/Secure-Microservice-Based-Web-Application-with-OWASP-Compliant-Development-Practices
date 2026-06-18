require('dotenv').config();
process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'securebook-hardcoded-secret-key-abc123';
process.env.PORT = process.env.PORT || '3000';
process.env.NODE_ENV = process.env.NODE_ENV || 'development';

const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const flash = require('connect-flash');
const rateLimit = require('express-rate-limit');
const path = require('path');
const seed = require('./src/seed');

const app = express();

// ── VIEW ENGINE (EJS auto-escapes all <%= %> — XSS prevention) ───────────
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// ── HELMET (security headers) ─────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc:  ["'self'"],
      styleSrc:   ["'self'", "'unsafe-inline'"],
      imgSrc:     ["'self'", "data:"],
      frameAncestors: ["'none'"],
    },
  },
  frameguard: { action: 'deny' },
  noSniff: true,
  referrerPolicy: { policy: 'same-origin' },
}));

// ── RATE LIMITING ─────────────────────────────────────────────────────────
app.use(rateLimit({ windowMs: 15*60*1000, max: 300 }));
app.use('/accounts/login', rateLimit({ windowMs: 15*60*1000, max: 20 }));

// ── PARSERS ───────────────────────────────────────────────────────────────
app.use(express.urlencoded({ extended: false, limit: '10kb' }));
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser(process.env.SESSION_SECRET));

// ── SESSION (OWASP ASVS V2: 30min timeout, HttpOnly, SameSite) ───────────
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  name: 'securebook.sid',
  cookie: {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    maxAge: 30 * 60 * 1000,
  },
}));

// ── CSRF TOKEN (session-based, SameSite=lax provides CSRF mitigation) ────
app.use((req, res, next) => {
  if (!req.session.csrfToken) {
    const crypto = require('crypto');
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  res.locals.csrfToken = req.session.csrfToken;
  next();
});

// CSRF validation for POST requests
app.use((req, res, next) => {
  if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) {
    const token = req.body._csrf || req.headers['x-csrf-token'];
    if (!token || token !== req.session.csrfToken) {
      return res.status(403).render('errors/403');
    }
  }
  next();
});

// ── FLASH & LOCALS ────────────────────────────────────────────────────────
app.use(flash());
app.use((req, res, next) => {
  res.locals.user    = req.session.user || null;
  res.locals.success = req.flash('success')[0] || null;
  res.locals.error   = req.flash('error')[0] || null;
  next();
});

// ── STATIC (only /public — uploads/ is NOT web-accessible) ───────────────
app.use('/css', express.static(path.join(__dirname, 'public/css')));

// ── ROUTES ────────────────────────────────────────────────────────────────
app.use('/', require('./src/routes'));

// ── ERROR HANDLERS ────────────────────────────────────────────────────────
app.use((req, res) => res.status(404).render('errors/404'));
app.use((err, req, res, next) => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    req.flash('error', 'File too large. Max 2MB.');
    return res.redirect('back');
  }
  console.error(err.stack);
  res.status(500).render('errors/500');
});

// ── START ─────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
seed().then(() => {
  app.listen(PORT, () => {
    console.log(`\n✅  SecureBook is running!`);
    console.log(`    Open: http://localhost:${PORT}`);
    console.log(`    Admin:  admin / Admin@secure123`);
    console.log(`    User:   alice / Alice@secure456\n`);
  });
}).catch(console.error);
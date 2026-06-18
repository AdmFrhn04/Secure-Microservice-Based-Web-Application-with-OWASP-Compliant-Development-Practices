const db = require('../database');

function requireLogin(req, res, next) {
  if (req.session && req.session.user) return next();
  req.flash('error', 'Please login to continue.');
  res.redirect('/accounts/login');
}

function requireAdmin(req, res, next) {
  if (req.session && req.session.user && req.session.user.role === 'admin') return next();
  db.auditlog.insert({ action:'ACCESS_DENIED', username: req.session?.user?.username||null, ipAddress: req.ip, description:'Non-admin tried admin route', timestamp: new Date().toISOString() });
  res.status(403).render('errors/403');
}

function canAccess(booking, user) {
  if (!booking || !user) return false;
  return booking.userId === user._id || user.role === 'admin';
}

// Brute force
const attempts = new Map();
function checkBrute(req, res, next) {
  const r = attempts.get(req.ip);
  if (r && r.lockedUntil && Date.now() < r.lockedUntil) {
    req.flash('error', 'Too many failed attempts. Try again in 1 hour.');
    return res.redirect('/accounts/login');
  }
  next();
}
function failLogin(ip) {
  const r = attempts.get(ip) || { count:0, lockedUntil:null };
  r.count++;
  if (r.count >= 5) r.lockedUntil = Date.now() + 3600000;
  attempts.set(ip, r);
}
function clearLogin(ip) { attempts.delete(ip); }

module.exports = { requireLogin, requireAdmin, canAccess, checkBrute, failLogin, clearLogin };

const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const db = require('./database');
const { requireLogin, requireAdmin, canAccess, checkBrute, failLogin, clearLogin } = require('./middleware/auth');
const { registerRules, loginRules, bookingRules, profileRules, getErrors, hasErrors } = require('./middleware/validation');

const router = express.Router();

// ── FILE UPLOAD SETUP ─────────────────────────────────────────────────────
const UPLOAD_DIR = path.join(__dirname, '../uploads/avatars');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (req, file, cb) => cb(null, uuidv4() + path.extname(file.originalname).toLowerCase()),
});
const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!['.jpg','.jpeg','.png'].includes(ext)) return cb(new Error('Only JPG/PNG allowed'));
    if (!['image/jpeg','image/png'].includes(file.mimetype)) return cb(new Error('Invalid file type'));
    cb(null, true);
  },
});

// ── AUDIT LOG HELPER ──────────────────────────────────────────────────────
async function log(action, req, desc='') {
  await db.auditlog.insert({
    action, desc: desc.substring(0,500),
    username: req.session?.user?.username || null,
    ipAddress: req.ip,
    userAgent: (req.headers['user-agent']||'').substring(0,200),
    timestamp: new Date().toISOString(),
  });
}

// ── HOME ──────────────────────────────────────────────────────────────────
router.get('/', (req, res) => res.redirect('/dashboard'));

// ── DASHBOARD ─────────────────────────────────────────────────────────────
router.get('/dashboard', requireLogin, async (req, res) => {
  try {
    const all = await db.bookings.find({ userId: req.session.user._id }, { bookingDate: -1 });
    const recent = all.slice(0,5);
    for (const b of recent) {
      const s = await db.services.findOne({ _id: b.serviceId });
      b.serviceName = s ? s.name : 'Unknown';
    }
    res.render('dashboard', { user: req.session.user, recentBookings: recent });
  } catch(e) { console.error(e); res.status(500).render('errors/500'); }
});

// ── ACCOUNTS: LOGIN ───────────────────────────────────────────────────────
router.get('/accounts/login', (req, res) => {
  if (req.session.user) return res.redirect('/dashboard');
  res.render('accounts/login', { csrfToken: req.session.csrfToken });
});

router.post('/accounts/login', checkBrute, loginRules, async (req, res) => {
  if (hasErrors(req)) {
    req.flash('error', 'Please enter username and password.');
    return res.redirect('/accounts/login');
  }
  try {
    const user = await db.users.findOne({ username: req.body.username.trim() });
    if (!user || !user.enabled || !await bcrypt.compare(req.body.password, user.password)) {
      failLogin(req.ip);
      await log('LOGIN_FAIL', req, `Failed: ${req.body.username.substring(0,30)}`);
      req.flash('error', 'Invalid username or password.');
      return res.redirect('/accounts/login');
    }
    clearLogin(req.ip);
    const sess = { _id: user._id, username: user.username, role: user.role, firstName: user.firstName };
    req.session.regenerate(err => {
      if (err) return res.redirect('/accounts/login');
      req.session.user = sess;
      log('LOGIN_SUCCESS', req, 'Login success');
      res.redirect('/dashboard');
    });
  } catch(e) { console.error(e); res.status(500).render('errors/500'); }
});

// ── ACCOUNTS: REGISTER ────────────────────────────────────────────────────
router.get('/accounts/register', (req, res) => {
  if (req.session.user) return res.redirect('/dashboard');
  res.render('accounts/register', { errors:{}, old:{}, csrfToken: req.session.csrfToken });
});

router.post('/accounts/register', registerRules, async (req, res) => {
  if (hasErrors(req)) {
    return res.render('accounts/register', { errors: getErrors(req), old: req.body, csrfToken: req.session.csrfToken });
  }
  try {
    const { username, email, firstName, lastName, password } = req.body;
    if (await db.users.findOne({ username: username.trim() }))
      return res.render('accounts/register', { errors:{ username:'Username already taken' }, old:req.body, csrfToken: req.session.csrfToken });
    if (await db.users.findOne({ email: email.toLowerCase() }))
      return res.render('accounts/register', { errors:{ email:'Email already registered' }, old:req.body, csrfToken: req.session.csrfToken });

    const user = await db.users.insert({
      username: username.trim(), email: email.toLowerCase(),
      password: await bcrypt.hash(password, 12),
      firstName: firstName.trim(), lastName: lastName.trim(),
      role:'user', phone:'', bio:'', avatarFilename:null, enabled:true,
      createdAt: new Date().toISOString(),
    });
    await log('LOGIN_SUCCESS', req, 'New registration');
    req.session.regenerate(err => {
      if (err) return res.redirect('/accounts/login');
      req.session.user = { _id: user._id, username: user.username, role: user.role, firstName: user.firstName };
      res.redirect('/dashboard');
    });
  } catch(e) { console.error(e); res.status(500).render('errors/500'); }
});

// ── ACCOUNTS: LOGOUT ──────────────────────────────────────────────────────
router.post('/accounts/logout', requireLogin, async (req, res) => {
  await log('LOGOUT', req);
  req.session.destroy(() => { res.clearCookie('securebook.sid'); res.redirect('/accounts/login'); });
});

// ── ACCOUNTS: PROFILE ─────────────────────────────────────────────────────
router.get('/accounts/profile', requireLogin, async (req, res) => {
  const user = await db.users.findOne({ _id: req.session.user._id });
  res.render('accounts/profile', { user, errors:{}, csrfToken: req.session.csrfToken });
});

router.post('/accounts/profile', requireLogin, upload.single('avatar'), profileRules, async (req, res) => {
  const user = await db.users.findOne({ _id: req.session.user._id });
  if (hasErrors(req)) return res.render('accounts/profile', { user, errors: getErrors(req), csrfToken: req.session.csrfToken });

  const upd = {
    firstName: (req.body.firstName||'').trim(),
    lastName:  (req.body.lastName||'').trim(),
    phone:     (req.body.phone||'').trim(),
    bio:       (req.body.bio||'').trim(),
  };
  if (req.file) {
    // Magic byte check
    const buf = fs.readFileSync(req.file.path);
    const ext = path.extname(req.file.filename).toLowerCase();
    const jpegMagic = buf[0]===0xFF && buf[1]===0xD8 && buf[2]===0xFF;
    const pngMagic  = buf[0]===0x89 && buf[1]===0x50 && buf[2]===0x4E && buf[3]===0x47;
    if ((['.jpg','.jpeg'].includes(ext) && !jpegMagic) || (ext==='.png' && !pngMagic)) {
      fs.unlinkSync(req.file.path);
      return res.render('accounts/profile', { user, errors:{ avatar:'File content does not match image type' }, csrfToken: req.session.csrfToken });
    }
    upd.avatarFilename = req.file.filename;
  }
  await db.users.update({ _id: req.session.user._id }, { $set: upd });
  await log('PROFILE_UPDATE', req);
  req.session.user.firstName = upd.firstName;
  req.flash('success', 'Profile updated!');
  res.redirect('/accounts/profile');
});

// ── BOOKINGS: LIST ────────────────────────────────────────────────────────
router.get('/bookings', requireLogin, async (req, res) => {
  try {
    let bookings = req.session.user.role === 'admin'
      ? await db.bookings.find({}, { bookingDate:-1 })
      : await db.bookings.find({ userId: req.session.user._id }, { bookingDate:-1 });

    for (const b of bookings) {
      const s = await db.services.findOne({ _id: b.serviceId });
      b.serviceName = s ? s.name : 'Unknown';
      if (req.session.user.role === 'admin') {
        const u = await db.users.findOne({ _id: b.userId });
        b.ownerUsername = u ? u.username : 'deleted';
      }
    }
    res.render('bookings/list', { bookings, user: req.session.user });
  } catch(e) { console.error(e); res.status(500).render('errors/500'); }
});

// ── BOOKINGS: CREATE ──────────────────────────────────────────────────────
router.get('/bookings/create', requireLogin, async (req, res) => {
  const services = await db.services.find({ active:true });
  res.render('bookings/form', { services, booking:null, errors:{}, old:{}, action:'Create', csrfToken: req.session.csrfToken });
});

router.post('/bookings/create', requireLogin, bookingRules, async (req, res) => {
  const services = await db.services.find({ active:true });
  if (hasErrors(req))
    return res.render('bookings/form', { services, booking:null, errors:getErrors(req), old:req.body, action:'Create', csrfToken: req.session.csrfToken });
  try {
    const { serviceId, bookingDate, bookingTime, notes } = req.body;
    const service = await db.services.findOne({ _id: serviceId, active:true });
    if (!service)
      return res.render('bookings/form', { services, booking:null, errors:{ serviceId:'Select a valid service' }, old:req.body, action:'Create', csrfToken: req.session.csrfToken });

    const conflict = await db.bookings.findOne({ serviceId, bookingDate, bookingTime, status:{ $in:['pending','confirmed'] } });
    if (conflict)
      return res.render('bookings/form', { services, booking:null, errors:{ bookingTime:'That slot is already booked.' }, old:req.body, action:'Create', csrfToken: req.session.csrfToken });

    const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let ref=''; const bytes=crypto.randomBytes(10);
    for(let i=0;i<10;i++) ref+=chars[bytes[i]%chars.length];

    const booking = await db.bookings.insert({
      _id: uuidv4(), userId: req.session.user._id,
      serviceId, bookingDate, bookingTime,
      notes: notes||'', status:'pending', reference:ref,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    await log('BOOKING_CREATE', req, `Created ${ref}`);
    req.flash('success', `Booking ${ref} created!`);
    res.redirect('/bookings');
  } catch(e) { console.error(e); res.status(500).render('errors/500'); }
});

// ── BOOKINGS: DETAIL ─────────────────────────────────────────────────────
router.get('/bookings/:id', requireLogin, async (req, res) => {
  try {
    const booking = await db.bookings.findOne({ _id: req.params.id });
    if (!booking) return res.status(404).render('errors/404');
    if (!canAccess(booking, req.session.user)) {
      await log('ACCESS_DENIED', req, `IDOR attempt: ${req.params.id}`);
      return res.status(403).render('errors/403');
    }
    const s = await db.services.findOne({ _id: booking.serviceId });
    booking.serviceName = s ? s.name : 'Unknown';
    res.render('bookings/detail', { booking, user: req.session.user, csrfToken: req.session.csrfToken });
  } catch(e) { console.error(e); res.status(500).render('errors/500'); }
});

// ── BOOKINGS: EDIT ────────────────────────────────────────────────────────
router.get('/bookings/:id/edit', requireLogin, async (req, res) => {
  try {
    const booking = await db.bookings.findOne({ _id: req.params.id });
    if (!booking) return res.status(404).render('errors/404');
    if (!canAccess(booking, req.session.user)) return res.status(403).render('errors/403');
    if (req.session.user.role !== 'admin' && booking.status !== 'pending') {
      req.flash('error','Only pending bookings can be edited.'); return res.redirect(`/bookings/${booking._id}`);
    }
    const services = await db.services.find({ active:true });
    res.render('bookings/form', { services, booking, errors:{}, old:booking, action:'Update', csrfToken: req.session.csrfToken });
  } catch(e) { console.error(e); res.status(500).render('errors/500'); }
});

router.post('/bookings/:id/edit', requireLogin, bookingRules, async (req, res) => {
  try {
    const booking = await db.bookings.findOne({ _id: req.params.id });
    if (!booking) return res.status(404).render('errors/404');
    if (!canAccess(booking, req.session.user)) return res.status(403).render('errors/403');
    const services = await db.services.find({ active:true });
    if (hasErrors(req))
      return res.render('bookings/form', { services, booking, errors:getErrors(req), old:req.body, action:'Update', csrfToken: req.session.csrfToken });

    const { serviceId, bookingDate, bookingTime, notes } = req.body;
    const conflict = await db.bookings.findOne({ _id:{ $ne:booking._id }, serviceId, bookingDate, bookingTime, status:{ $in:['pending','confirmed'] } });
    if (conflict)
      return res.render('bookings/form', { services, booking, errors:{ bookingTime:'That slot is already booked.' }, old:req.body, action:'Update', csrfToken: req.session.csrfToken });

    await db.bookings.update({ _id:booking._id }, { $set:{ serviceId, bookingDate, bookingTime, notes:notes||'', updatedAt:new Date().toISOString() } });
    await log('BOOKING_UPDATE', req, `Updated ${booking.reference}`);
    req.flash('success','Booking updated.');
    res.redirect(`/bookings/${booking._id}`);
  } catch(e) { console.error(e); res.status(500).render('errors/500'); }
});

// ── BOOKINGS: DELETE ──────────────────────────────────────────────────────
router.post('/bookings/:id/delete', requireLogin, async (req, res) => {
  try {
    const booking = await db.bookings.findOne({ _id: req.params.id });
    if (!booking) return res.status(404).render('errors/404');
    if (!canAccess(booking, req.session.user)) return res.status(403).render('errors/403');
    await db.bookings.remove({ _id: booking._id });
    await log('BOOKING_DELETE', req, `Deleted ${booking.reference}`);
    req.flash('success', `Booking ${booking.reference} deleted.`);
    res.redirect('/bookings');
  } catch(e) { console.error(e); res.status(500).render('errors/500'); }
});

// ── BOOKINGS: STATUS (admin) ──────────────────────────────────────────────
router.post('/bookings/:id/status', requireAdmin, async (req, res) => {
  try {
    const booking = await db.bookings.findOne({ _id: req.params.id });
    if (!booking) return res.status(404).render('errors/404');
    const allowed = ['pending','confirmed','cancelled','completed'];
    if (!allowed.includes(req.body.status)) return res.status(400).render('errors/400');
    await db.bookings.update({ _id:booking._id }, { $set:{ status:req.body.status, updatedAt:new Date().toISOString() } });
    await log('ADMIN_ACTION', req, `Status → ${req.body.status} for ${booking.reference}`);
    req.flash('success','Status updated.');
    res.redirect(`/bookings/${booking._id}`);
  } catch(e) { console.error(e); res.status(500).render('errors/500'); }
});

// ── AUDIT LOG (admin) ─────────────────────────────────────────────────────
router.get('/auditlog', requireAdmin, async (req, res) => {
  try {
    let logs = await db.auditlog.find({}, { timestamp:-1 });
    const actionFilter = req.query.action || '';
    if (actionFilter) logs = logs.filter(l => l.action === actionFilter);
    const page = Math.max(1, parseInt(req.query.page)||1);
    const perPage = 25;
    const totalPages = Math.max(1, Math.ceil(logs.length/perPage));
    const paginated = logs.slice((page-1)*perPage, page*perPage);
    const actions = ['LOGIN_SUCCESS','LOGIN_FAIL','LOGOUT','BOOKING_CREATE','BOOKING_UPDATE','BOOKING_DELETE','PROFILE_UPDATE','ADMIN_ACTION','ACCESS_DENIED'];
    res.render('auditlog/list', { logs:paginated, actions, actionFilter, page, totalPages, user:req.session.user });
  } catch(e) { console.error(e); res.status(500).render('errors/500'); }
});

module.exports = router;

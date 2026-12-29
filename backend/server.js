const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const crypto = require('node:crypto');
const nodemailer = require('nodemailer');
const { rateLimit } = require('express-rate-limit');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(64).toString('hex');
const SESSION_COOKIE = 'booknest_session';

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '1mb' }));

const bookSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    author: { type: String, required: true, trim: true, maxlength: 120 },
    isbn: { type: String, trim: true, sparse: true, unique: true },
    category: { type: String, required: true, trim: true, maxlength: 80 },
    publishedYear: { type: Number, min: 0, max: 9999 },
    pricePkr: { type: Number, min: 0, required: true, default: 0 },
    totalCopies: { type: Number, required: true, min: 1 },
    availableCopies: { type: Number, required: true, min: 0 },
  },
  { timestamps: true },
);
const memberSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    phone: { type: String, trim: true, maxlength: 30 },
  },
  { timestamps: true },
);
const loanSchema = new mongoose.Schema(
  {
    book: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
    member: { type: mongoose.Schema.Types.ObjectId, ref: 'Member', required: true },
    issueDate: { type: Date, required: true },
    dueDate: { type: Date, required: true },
    returnDate: Date,
    status: { type: String, enum: ['issued', 'returned'], default: 'issued' },
  },
  { timestamps: true },
);

const Book = mongoose.model('Book', bookSchema);
const Member = mongoose.model('Member', memberSchema);
const Loan = mongoose.model('Loan', loanSchema);
const adminSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    passwordHash: { type: String, required: true, select: false },
    sessionVersion: { type: Number, default: 0 },
    resetTokenHash: { type: String, select: false },
    resetTokenExpires: { type: Date, select: false },
    role: { type: String, enum: ['admin'], default: 'admin', unique: true },
  },
  { timestamps: true },
);
const Admin = mongoose.model('Admin', adminSchema);

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ message: 'Too many login attempts. Please try again later.' }),
});
const resetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ message: 'Too many password reset requests. Please try again later.' }),
});
const setupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ message: 'Too many setup attempts. Please try again later.' }),
});

function validEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function validPassword(password) {
  return typeof password === 'string' && password.length >= 8 && password.length <= 128;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

function passwordMatches(password, storedHash) {
  const [saltHex, hashHex] = storedHash.split(':');
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function signSession(user) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    sub: user._id.toString(),
    ver: user.sessionVersion,
    iat: now,
    exp: now + 60 * 60 * 12,
  })).toString('base64url');
  const body = `${header}.${payload}`;
  const signature = crypto.createHmac('sha256', JWT_SECRET).update(body).digest('base64url');
  return `${body}.${signature}`;
}

function verifySession(token) {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  const body = `${header}.${payload}`;
  const expected = crypto.createHmac('sha256', JWT_SECRET).update(body).digest();
  let actual;
  let claims;
  try {
    actual = Buffer.from(signature, 'base64url');
    claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  if (claims.exp <= Math.floor(Date.now() / 1000) || typeof claims.sub !== 'string') return null;
  return claims;
}

function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 12 * 60 * 60 * 1000,
    path: '/',
  };
}

function setSession(res, admin) {
  res.cookie(SESSION_COOKIE, signSession(admin), sessionCookieOptions());
  return { email: admin.email };
}

function clearSession(res) {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  });
}

function getSessionToken(req) {
  const cookie = (req.headers.cookie || '').split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  return cookie ? cookie.slice(SESSION_COOKIE.length + 1) : '';
}

async function authenticatedAdmin(req, res) {
  const claims = verifySession(getSessionToken(req));
  if (!claims) return null;
  const admin = await Admin.findById(claims.sub).select('email sessionVersion');
  if (!admin || admin.sessionVersion !== claims.ver) {
    clearSession(res);
    return null;
  }
  return admin;
}

const requireAdmin = asyncRoute(async (req, res, next) => {
  req.admin = await authenticatedAdmin(req, res);
  if (!req.admin) return res.status(401).json({ message: 'Please sign in to continue.' });
  next();
});

function passwordResetMailer() {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
  const port = Number(process.env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SMTP_PORT must be a valid port number.');
  }
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === 'true' || port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
}

function validId(id) {
  return mongoose.isValidObjectId(id);
}

app.get('/', (req, res) => {
  res.json({ message: 'BookNest Library API', health: '/api/health' });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' });
});

app.get('/api/auth/setup-status', asyncRoute(async (_req, res) => {
  res.json({ setupRequired: !(await Admin.exists({ role: 'admin' })) });
}));

app.post('/api/auth/setup', setupLimiter, asyncRoute(async (req, res) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const { password } = req.body;
  if (!validEmail(email) || !validPassword(password)) {
    return res.status(400).json({ message: 'Enter a valid email and a password between 8 and 128 characters.' });
  }
  if (await Admin.exists({ role: 'admin' })) {
    return res.status(409).json({ message: 'The library administrator is already set up.' });
  }
  let admin;
  try {
    admin = await Admin.create({ email, passwordHash: hashPassword(password) });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'The library administrator is already set up.' });
    }
    throw error;
  }
  res.status(201).json({ user: setSession(res, admin) });
}));

app.post('/api/auth/login', loginLimiter, asyncRoute(async (req, res) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!validEmail(email) || !password) {
    return res.status(400).json({ message: 'Enter your email and password.' });
  }
  const admin = await Admin.findOne({ email }).select('+passwordHash');
  if (!admin || !passwordMatches(password, admin.passwordHash)) {
    return res.status(401).json({ message: 'Email or password is incorrect.' });
  }
  res.json({ user: setSession(res, admin) });
}));

app.get('/api/auth/me', asyncRoute(async (req, res) => {
  const admin = await authenticatedAdmin(req, res);
  res.json({ user: admin ? { email: admin.email } : null });
}));

app.post('/api/auth/logout', asyncRoute(async (req, res) => {
  const admin = await authenticatedAdmin(req, res);
  if (admin) {
    admin.sessionVersion += 1;
    await admin.save();
  }
  clearSession(res);
  res.json({ message: 'Signed out.' });
}));

app.post('/api/auth/forgot-password', resetLimiter, asyncRoute(async (req, res) => {
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!validEmail(email)) return res.status(400).json({ message: 'Enter a valid email address.' });
  const mailer = passwordResetMailer();
  if (!mailer && process.env.NODE_ENV === 'production') {
    return res.status(503).json({ message: 'Password reset email is not configured yet. Ask the administrator for help.' });
  }
  const admin = await Admin.findOne({ email });
  const message = mailer
    ? 'If an administrator account exists for that email, a password reset link has been sent.'
    : 'If this admin email exists, a local password reset link is ready below.';
  if (!admin) {
    if (process.env.NODE_ENV !== 'production' && !mailer) {
      return res.json({
        message: 'No admin account was found for this email. Use the same email you entered during the one-time admin setup.',
      });
    }
    return res.json({ message });
  }

  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
  await Admin.updateOne({ _id: admin._id }, { $set: { resetTokenHash: tokenHash, resetTokenExpires: expiresAt } });
  const resetUrl = new URL('/', process.env.CLIENT_URL || 'http://localhost:5173');
  resetUrl.searchParams.set('resetToken', token);
  if (!mailer) {
    console.info(`BookNest password reset link (development only): ${resetUrl.toString()}`);
    return res.json({ message, developmentResetUrl: resetUrl.toString() });
  }
  try {
    await mailer.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to: admin.email,
      subject: 'Reset your BookNest password',
      text: `Use this link within 30 minutes to reset your password: ${resetUrl.toString()}`,
      html: `<p>Use the link below within 30 minutes to reset your BookNest password.</p><p><a href="${resetUrl.toString()}">Reset password</a></p>`,
    });
  } catch (error) {
    await Admin.updateOne(
      { _id: admin._id, resetTokenHash: tokenHash },
      { $unset: { resetTokenHash: 1, resetTokenExpires: 1 } },
    );
    throw error;
  }
  res.json({ message });
}));

app.post('/api/auth/reset-password', resetLimiter, asyncRoute(async (req, res) => {
  const { token, password } = req.body;
  if (typeof token !== 'string' || !validPassword(password)) {
    return res.status(400).json({ message: 'Use a valid reset link and a password between 8 and 128 characters.' });
  }
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const admin = await Admin.findOne({
    resetTokenHash: tokenHash,
    resetTokenExpires: { $gt: new Date() },
  }).select('+resetTokenHash +resetTokenExpires');
  if (!admin) return res.status(400).json({ message: 'This reset link is invalid or expired. Request a new one.' });
  admin.passwordHash = hashPassword(password);
  admin.sessionVersion += 1;
  admin.resetTokenHash = undefined;
  admin.resetTokenExpires = undefined;
  await admin.save();
  clearSession(res);
  res.json({ message: 'Password reset successfully. Sign in with your new password.' });
}));

app.use('/api', requireAdmin);

app.get('/api/books', asyncRoute(async (req, res) => {
  const search = String(req.query.search || '').trim();
  const filter = search
    ? { $or: ['title', 'author', 'category', 'isbn'].map((field) => ({ [field]: { $regex: search, $options: 'i' } })) }
    : {};
  const books = await Book.find(filter).sort({ createdAt: -1 });
  res.json(books);
}));

app.post('/api/books', asyncRoute(async (req, res) => {
  const totalCopies = Number(req.body.totalCopies);
  if (!Number.isInteger(totalCopies) || totalCopies < 1) {
    return res.status(400).json({ message: 'Total copies must be a whole number greater than zero.' });
  }
  const pricePkr = req.body.pricePkr === undefined ? 0 : Number(req.body.pricePkr);
  if (!Number.isFinite(pricePkr) || pricePkr < 0) {
    return res.status(400).json({ message: 'Book price must be a valid amount greater than or equal to zero.' });
  }
  const book = await Book.create({
    title: req.body.title,
    author: req.body.author,
    category: req.body.category,
    publishedYear: req.body.publishedYear,
    pricePkr,
    totalCopies,
    availableCopies: totalCopies,
    isbn: req.body.isbn || undefined,
  });
  res.status(201).json(book);
}));

app.put('/api/books/:id', asyncRoute(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid book ID.' });
  const currentBook = await Book.findById(req.params.id);
  if (!currentBook) return res.status(404).json({ message: 'Book not found.' });
  const totalCopies = Number(req.body.totalCopies);
  const pricePkr = req.body.pricePkr === undefined ? currentBook.pricePkr || 0 : Number(req.body.pricePkr);
  const issuedCopies = currentBook.totalCopies - currentBook.availableCopies;
  if (!Number.isInteger(totalCopies) || totalCopies < Math.max(1, issuedCopies)) {
    return res.status(400).json({ message: `Total copies cannot be less than the ${issuedCopies} copies currently issued.` });
  }
  if (!Number.isFinite(pricePkr) || pricePkr < 0) {
    return res.status(400).json({ message: 'Book price must be a valid amount greater than or equal to zero.' });
  }
  const updates = {
    title: req.body.title,
    author: req.body.author,
    category: req.body.category,
    publishedYear: req.body.publishedYear,
    pricePkr,
    totalCopies,
    availableCopies: totalCopies - issuedCopies,
  };
  if (req.body.isbn) updates.isbn = req.body.isbn;
  const updateDocument = { $set: updates };
  if (!req.body.isbn) updateDocument.$unset = { isbn: 1 };
  const book = await Book.findOneAndUpdate(
    {
      _id: req.params.id,
      totalCopies: currentBook.totalCopies,
      availableCopies: currentBook.availableCopies,
    },
    updateDocument,
    { new: true, runValidators: true },
  );
  if (!book) return res.status(409).json({ message: 'Book inventory changed while editing. Reload and try again.' });
  res.json(book);
}));

app.delete('/api/books/:id', asyncRoute(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid book ID.' });
  const book = await Book.findById(req.params.id);
  if (!book) return res.status(404).json({ message: 'Book not found.' });
  if (book.availableCopies !== book.totalCopies) {
    return res.status(409).json({ message: 'Return all issued copies before deleting this book.' });
  }
  await book.deleteOne();
  res.json({ message: 'Book deleted.' });
}));

app.get('/api/members', asyncRoute(async (req, res) => {
  const members = await Member.find().sort({ createdAt: -1 });
  res.json(members);
}));

app.post('/api/members', asyncRoute(async (req, res) => {
  const member = await Member.create({
    fullName: req.body.fullName,
    email: req.body.email,
    phone: req.body.phone,
  });
  res.status(201).json(member);
}));

app.put('/api/members/:id', asyncRoute(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid member ID.' });
  const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const phone = typeof req.body.phone === 'string' ? req.body.phone.trim() : '';
  if (!fullName || fullName.length > 120 || !validEmail(email) || phone.length > 30) {
    return res.status(400).json({ message: 'Enter a valid name, email address, and phone number.' });
  }
  const member = await Member.findByIdAndUpdate(
    req.params.id,
    { $set: { fullName, email, phone } },
    { returnDocument: 'after', runValidators: true },
  );
  if (!member) return res.status(404).json({ message: 'Member not found.' });
  res.json(member);
}));

app.delete('/api/members/:id', asyncRoute(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid member ID.' });
  const member = await Member.findById(req.params.id);
  if (!member) return res.status(404).json({ message: 'Member not found.' });
  if (await Loan.exists({ member: member._id })) {
    return res.status(409).json({ message: 'This member has loan history and cannot be deleted. Edit the member details instead.' });
  }
  await member.deleteOne();
  res.json({ message: 'Member deleted.' });
}));

app.get('/api/loans', asyncRoute(async (req, res) => {
  const loans = await Loan.find().populate('book', 'title author').populate('member', 'fullName email').sort({ createdAt: -1 });
  res.json(loans);
}));

app.post('/api/loans', asyncRoute(async (req, res) => {
  const { bookId, memberId } = req.body;
  if (!validId(bookId) || !validId(memberId)) {
    return res.status(400).json({ message: 'Select a valid book and member.' });
  }
  const dueDate = req.body.dueDate ? new Date(req.body.dueDate) : null;
  if (!dueDate || Number.isNaN(dueDate.getTime()) || dueDate <= new Date()) {
    return res.status(400).json({ message: 'Choose a due date in the future.' });
  }
  const member = await Member.findById(memberId);
  if (!member) return res.status(404).json({ message: 'Member not found.' });
  const book = await Book.findOneAndUpdate(
    { _id: bookId, availableCopies: { $gt: 0 } },
    { $inc: { availableCopies: -1 } },
    { new: true },
  );
  if (!book) return res.status(409).json({ message: 'This book is not available right now.' });
  let loan;
  try {
    loan = await Loan.create({ book: book._id, member: member._id, issueDate: new Date(), dueDate });
  } catch (error) {
    await Book.updateOne({ _id: book._id }, { $inc: { availableCopies: 1 } });
    throw error;
  }
  await loan.populate('book', 'title author');
  await loan.populate('member', 'fullName email');
  res.status(201).json(loan);
}));

app.patch('/api/loans/:id/return', asyncRoute(async (req, res) => {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid loan ID.' });
  const loan = await Loan.findOneAndUpdate(
    { _id: req.params.id, status: 'issued' },
    { status: 'returned', returnDate: new Date() },
    { new: true },
  );
  if (!loan) return res.status(404).json({ message: 'Active loan not found; it may already be returned.' });
  try {
    const inventory = await Book.updateOne({ _id: loan.book }, { $inc: { availableCopies: 1 } });
    if (inventory.matchedCount !== 1) throw new Error('The loan book no longer exists in the catalog.');
  } catch (error) {
    await Loan.updateOne(
      { _id: loan._id, status: 'returned' },
      { $set: { status: 'issued' }, $unset: { returnDate: 1 } },
    );
    throw error;
  }
  await loan.populate('book', 'title author');
  await loan.populate('member', 'fullName email');
  res.json(loan);
}));

app.get('/api/dashboard', asyncRoute(async (req, res) => {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfNextWeek = new Date(startOfToday);
  startOfNextWeek.setDate(startOfNextWeek.getDate() + 7);
  const overdueFilter = { status: 'issued', dueDate: { $lt: startOfToday } };
  const dueSoonFilter = {
    status: 'issued',
    dueDate: { $gte: startOfToday, $lt: startOfNextWeek },
  };
  const [
    bookCount,
    memberCount,
    activeLoans,
    copyTotals,
    recentBooks,
    activeLoanCount,
    overdueLoans,
    overdueCount,
    dueSoonLoans,
    dueSoonCount,
  ] = await Promise.all([
    Book.countDocuments(),
    Member.countDocuments(),
    Loan.find({ status: 'issued' }).populate('book', 'title author').populate('member', 'fullName email').sort({ createdAt: -1 }).limit(5),
    Book.aggregate([{
      $group: {
        _id: null,
        total: { $sum: '$totalCopies' },
        available: { $sum: '$availableCopies' },
        catalogValuePkr: { $sum: { $multiply: [{ $ifNull: ['$pricePkr', 0] }, '$totalCopies'] } },
      },
    }]),
    Book.find().sort({ createdAt: -1 }).limit(5),
    Loan.countDocuments({ status: 'issued' }),
    Loan.find(overdueFilter).populate('book', 'title author').populate('member', 'fullName email').sort({ dueDate: 1 }).limit(5),
    Loan.countDocuments(overdueFilter),
    Loan.find(dueSoonFilter).populate('book', 'title author').populate('member', 'fullName email').sort({ dueDate: 1 }).limit(5),
    Loan.countDocuments(dueSoonFilter),
  ]);
  res.json({
    totalTitles: bookCount,
    totalCopies: copyTotals[0]?.total || 0,
    availableCopies: copyTotals[0]?.available || 0,
    issuedCopies: (copyTotals[0]?.total || 0) - (copyTotals[0]?.available || 0),
    catalogValuePkr: copyTotals[0]?.catalogValuePkr || 0,
    members: memberCount,
    activeLoanCount,
    activeLoans,
    recentBooks,
    overdueLoans,
    overdueCount,
    dueSoonLoans,
    dueSoonCount,
  });
}));

app.use((req, res) => res.status(404).json({ message: 'Route not found.' }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.code === 11000) {
    return res.status(409).json({ message: 'A record with that email or ISBN already exists.' });
  }
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ message: error.message });
  }
  console.error(error);
  res.status(500).json({ message: 'Something went wrong on the server.' });
});

async function start() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required. Add it to backend/.env before starting the API.');
  }
  if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is required when NODE_ENV is production.');
  }
  await mongoose.connect(process.env.MONGODB_URI);
  await Admin.init();
  app.listen(PORT, () => console.log(`BookNest API listening on http://localhost:${PORT}`));
}

if (require.main === module) {
  start().catch((error) => {
    console.error(`Unable to start API: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = app;

// ============================================================
//  VakilConnect Local Dev Server
//  Zero-config: uses SQLite, no PostgreSQL needed
//  Run: node server.js
// ============================================================

const express = require('express');
const http = require('http');
const cors = require('cors');
const path = require('path');
const jwt = require('jsonwebtoken');
const Database = require('better-sqlite3');
const { Server } = require('socket.io');

const PORT = 4000;
const JWT_SECRET = 'local-dev-secret-change-in-prod';

// ============ DATABASE SETUP ============
// Try local folder first; fall back to OS temp if filesystem doesn't support SQLite (e.g., some network drives)
const os = require('os');
function openDb(p) {
  const d = new Database(p);
  try { d.pragma('journal_mode = WAL'); } catch (e) {}
  try { d.pragma('foreign_keys = ON'); } catch (e) {}
  return d;
}
let dbPath = path.join(__dirname, 'vakilconnect.db');
let db;
try {
  db = openDb(dbPath);
  // Smoke-test a write to verify FS supports SQLite
  db.prepare('CREATE TABLE IF NOT EXISTS _probe (id INTEGER)').run();
  db.prepare('DROP TABLE _probe').run();
} catch (err) {
  console.log('  [INFO] Local folder does not support SQLite writes, using OS temp folder');
  try { db && db.close(); } catch (e) {}
  dbPath = path.join(os.tmpdir(), 'vakilconnect.db');
  db = openDb(dbPath);
}
console.log('  [DB]', dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE,
    phone TEXT,
    full_name TEXT,
    role TEXT DEFAULT 'client',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS advocates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id),
    bar_council_id TEXT UNIQUE,
    specializations TEXT,
    city TEXT,
    experience_years INTEGER,
    starting_fee REAL,
    rating REAL DEFAULT 0,
    total_reviews INTEGER DEFAULT 0,
    bio TEXT,
    verified INTEGER DEFAULT 1,
    verification_status TEXT DEFAULT 'approved',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS cases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_number TEXT UNIQUE,
    client_id INTEGER REFERENCES users(id),
    advocate_id INTEGER REFERENCES advocates(id),
    case_type TEXT,
    title TEXT,
    description TEXT,
    city TEXT,
    budget_min REAL,
    budget_max REAL,
    urgency TEXT,
    status TEXT DEFAULT 'posted',
    total_fee REAL,
    platform_fee REAL,
    timeline TEXT DEFAULT '[]',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS escrow_milestones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id INTEGER REFERENCES cases(id),
    milestone_name TEXT,
    amount REAL,
    percentage INTEGER,
    sequence_order INTEGER,
    status TEXT DEFAULT 'locked',
    paid_at DATETIME,
    released_at DATETIME
  );
  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id INTEGER REFERENCES cases(id),
    sender_id INTEGER REFERENCES users(id),
    receiver_id INTEGER REFERENCES users(id),
    message TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS disputes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id INTEGER REFERENCES cases(id),
    raised_by INTEGER REFERENCES users(id),
    issue_type TEXT,
    amount_in_dispute REAL,
    status TEXT DEFAULT 'open',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    advocate_id INTEGER REFERENCES advocates(id),
    plan TEXT,
    mrr REAL,
    status TEXT DEFAULT 'active',
    next_billing_date TEXT
  );
`);

// ============ SEED DATA ============
function seed() {
  const count = db.prepare('SELECT COUNT(*) as n FROM advocates').get().n;
  if (count > 0) return;

  console.log('  Seeding database...');
  const advocates = [
    {name:'Priya Sharma', email:'priya@vakil.in', bar:'D/2345/2012', specs:'Court Marriage,Family Law', city:'Delhi', exp:12, fee:8500, rating:4.9, reviews:327, bio:'Specialist in court marriage registrations with 12+ years experience. 98% success rate.'},
    {name:'Rajesh Kumar', email:'rajesh@vakil.in', bar:'M/1203/2006', specs:'Criminal Defense', city:'Mumbai', exp:18, fee:25000, rating:4.8, reviews:412, bio:'Senior criminal lawyer with High Court experience.'},
    {name:'Anita Desai', email:'anita@vakil.in', bar:'K/4567/2014', specs:'Property,Real Estate', city:'Bangalore', exp:10, fee:12000, rating:4.7, reviews:256, bio:'Property law expert, RERA specialist.'},
    {name:'Vikram Singh', email:'vikram@vakil.in', bar:'D/8901/2009', specs:'Divorce,Family Law', city:'Delhi', exp:15, fee:18000, rating:4.9, reviews:589, bio:'Empathetic divorce lawyer. 90% mutual consent rate.'},
    {name:'Sneha Reddy', email:'sneha@vakil.in', bar:'K/2341/2016', specs:'Corporate,Startups', city:'Bangalore', exp:8, fee:35000, rating:4.8, reviews:187, bio:'Startup lawyer. 40+ funded startups advised.'},
    {name:'Mohammed Khan', email:'khan@vakil.in', bar:'M/5678/2010', specs:'Criminal,Cyber Crime', city:'Mumbai', exp:14, fee:22000, rating:4.7, reviews:298, bio:'Cybercrime and white-collar defense specialist.'},
    {name:'Kavita Menon', email:'kavita@vakil.in', bar:'T/3456/2013', specs:'Cheque Bounce,NI Act', city:'Chennai', exp:11, fee:6500, rating:4.9, reviews:445, bio:'NI Act expert. Recovered ₹50 crore+ for clients.'},
    {name:'Arjun Nair', email:'arjun@vakil.in', bar:'W/7890/2015', specs:'Labour,Employment', city:'Kolkata', exp:9, fee:9500, rating:4.6, reviews:134, bio:'Employment law specialist.'},
    {name:'Pooja Bhatt', email:'pooja@vakil.in', bar:'M/4321/2017', specs:'Court Marriage,Registration', city:'Pune', exp:7, fee:7000, rating:4.8, reviews:201, bio:'Quick turnaround for marriage registrations.'},
    {name:'Suresh Iyer', email:'suresh@vakil.in', bar:'A/5432/2008', specs:'Tax,GST', city:'Hyderabad', exp:16, fee:28000, rating:4.7, reviews:167, bio:'Former IT officer. Tax tribunal expert.'},
    {name:'Neha Gupta', email:'neha@vakil.in', bar:'D/6543/2018', specs:'Property,Civil', city:'Delhi', exp:6, fee:10500, rating:4.5, reviews:98, bio:'Civil litigation specialist.'},
    {name:'Amit Patel', email:'amit@vakil.in', bar:'M/1234/2004', specs:'Corporate,Mergers', city:'Mumbai', exp:20, fee:55000, rating:4.9, reviews:312, bio:'M&A expert. Deals worth ₹2000+ crores.'}
  ];

  const insertUser = db.prepare('INSERT INTO users (email, full_name, role) VALUES (?, ?, ?)');
  const insertAdv = db.prepare(`INSERT INTO advocates (user_id, bar_council_id, specializations, city, experience_years, starting_fee, rating, total_reviews, bio) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);

  advocates.forEach(a => {
    const r = insertUser.run(a.email, a.name, 'advocate');
    insertAdv.run(r.lastInsertRowid, a.bar, a.specs, a.city, a.exp, a.fee, a.rating, a.reviews, a.bio);
  });

  // Admin + test client
  insertUser.run('admin@vakilconnect.in', 'Platform Admin', 'admin');
  const clientRun = insertUser.run('client@test.in', 'Test Client', 'client');

  // Sample active case
  const caseNo = 'VC-' + new Date().getFullYear() + '-00347';
  const timeline = JSON.stringify([
    {title:'Case Posted', date:'Apr 12, 2026', state:'done'},
    {title:'Advocate Hired — Priya Sharma', date:'Apr 13, 2026', state:'done'},
    {title:'Initial Consultation', date:'Apr 14, 2026', state:'done'},
    {title:'Documents Submitted', date:'Apr 18, 2026', state:'done'},
    {title:'30-Day Notice Period', date:'Apr 19 - May 19', state:'active'},
    {title:'Registration Hearing', date:'May 20, 2026', state:'pending'}
  ]);
  const caseRun = db.prepare(`INSERT INTO cases (case_number, client_id, advocate_id, case_type, title, description, city, status, total_fee, platform_fee, timeline)
    VALUES (?, ?, 1, 'Court Marriage', 'Court Marriage Registration - Delhi', 'Need advocate for court marriage', 'Delhi', 'in_progress', 8500, 425, ?)`)
    .run(caseNo, clientRun.lastInsertRowid, timeline);

  const msIns = db.prepare('INSERT INTO escrow_milestones (case_id, milestone_name, amount, percentage, sequence_order, status, paid_at, released_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const now = new Date().toISOString();
  msIns.run(caseRun.lastInsertRowid, 'Initial Consultation', 2000, 25, 1, 'released', now, now);
  msIns.run(caseRun.lastInsertRowid, 'Documentation & Filing', 3000, 35, 2, 'released', now, now);
  msIns.run(caseRun.lastInsertRowid, 'Hearing Representation', 2500, 30, 3, 'escrow', now, null);
  msIns.run(caseRun.lastInsertRowid, 'Case Closure', 1000, 10, 4, 'locked', null, null);

  // Sample chat messages
  const chatIns = db.prepare('INSERT INTO chat_messages (case_id, sender_id, receiver_id, message) VALUES (?, ?, ?, ?)');
  chatIns.run(caseRun.lastInsertRowid, 1, clientRun.lastInsertRowid, 'Hello! Aapke documents mil gaye hain. SDM office ne 30-day notice accept kar liya hai.');
  chatIns.run(caseRun.lastInsertRowid, clientRun.lastInsertRowid, 1, 'Great! Koi aur document chahiye?');
  chatIns.run(caseRun.lastInsertRowid, 1, clientRun.lastInsertRowid, 'Nahi, abhi bas wait karna hai. Next hearing 20 May ko hai.');

  // Sample disputes
  const disIns = db.prepare('INSERT INTO disputes (case_id, raised_by, issue_type, amount_in_dispute) VALUES (?, ?, ?, ?)');
  disIns.run(caseRun.lastInsertRowid, clientRun.lastInsertRowid, 'Non-delivery of service', 25000);
  disIns.run(caseRun.lastInsertRowid, clientRun.lastInsertRowid, 'Quality concerns', 12000);

  // Sample subscriptions
  const subIns = db.prepare('INSERT INTO subscriptions (advocate_id, plan, mrr, status, next_billing_date) VALUES (?, ?, ?, ?, ?)');
  subIns.run(1, 'Premium Pro', 4999, 'active', 'May 15, 2026');
  subIns.run(2, 'Premium Pro', 4999, 'active', 'May 3, 2026');
  subIns.run(3, 'Standard', 1999, 'active', 'May 8, 2026');
  subIns.run(5, 'Enterprise', 9999, 'active', 'May 22, 2026');

  // Pending verifications (unverified advocates)
  [
    {name:'Rohit Verma', email:'rohit@new.in', bar:'D/1234/2024', specs:'Criminal', city:'Delhi'},
    {name:'Swati Mishra', email:'swati@new.in', bar:'M/5678/2023', specs:'Family Law', city:'Mumbai'},
    {name:'Karan Joshi', email:'karan@new.in', bar:'K/9012/2024', specs:'Corporate', city:'Bangalore'},
    {name:'Ritika Agarwal', email:'ritika@new.in', bar:'D/3456/2022', specs:'Property', city:'Delhi'},
    {name:'Arjun Roy', email:'arjun.r@new.in', bar:'W/7890/2023', specs:'Labour', city:'Kolkata'}
  ].forEach(a => {
    const u = insertUser.run(a.email, a.name, 'advocate');
    db.prepare(`INSERT INTO advocates (user_id, bar_council_id, specializations, city, experience_years, starting_fee, verified, verification_status)
      VALUES (?, ?, ?, ?, 5, 10000, 0, 'pending')`).run(u.lastInsertRowid, a.bar, a.specs, a.city);
  });

  console.log('  ✓ Seeded 12 verified advocates + 5 pending + 1 test client + sample case');
}
seed();

// ============ APP SETUP ============
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, '..'))); // serve frontend

// ============ AUTH HELPERS ============
function signToken(userId) { return jwt.sign({ userId }, JWT_SECRET, { expiresIn: '30d' }); }
function requireAuth(req, res, next) {
  const h = req.headers.authorization;
  if (!h?.startsWith('Bearer ')) return res.status(401).json({ error: 'No token' });
  try {
    const d = jwt.verify(h.split(' ')[1], JWT_SECRET);
    req.user = db.prepare('SELECT * FROM users WHERE id = ?').get(d.userId);
    if (!req.user) return res.status(401).json({ error: 'User not found' });
    next();
  } catch { res.status(401).json({ error: 'Invalid token' }); }
}

// ============ ROUTES ============

// --- AUTH ---
app.post('/api/auth/send-otp', (req, res) => {
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  console.log(`\n  🔐 OTP for ${req.body.identifier}: ${otp}\n`);
  res.json({ success: true, message: 'OTP sent', debug_otp: otp });
});

app.post('/api/auth/verify-otp', (req, res) => {
  const { identifier, otp, full_name } = req.body;
  if (!otp || otp.length !== 6) return res.status(400).json({ error: 'Invalid OTP' });

  const isEmail = identifier.includes('@');
  const field = isEmail ? 'email' : 'phone';
  let user = db.prepare(`SELECT * FROM users WHERE ${field} = ?`).get(identifier);

  if (!user) {
    const r = db.prepare(`INSERT INTO users (${field}, full_name, role) VALUES (?, ?, 'client')`)
      .run(identifier, full_name || identifier.split('@')[0]);
    user = db.prepare('SELECT * FROM users WHERE id = ?').get(r.lastInsertRowid);
  }
  res.json({ success: true, token: signToken(user.id), user });
});

app.get('/api/auth/me', requireAuth, (req, res) => res.json({ user: req.user }));

// --- ADVOCATES ---
app.get('/api/advocates', (req, res) => {
  const { city, specialization, search, sort = 'rating' } = req.query;
  let sql = `SELECT a.*, u.full_name, u.email FROM advocates a
             JOIN users u ON a.user_id = u.id WHERE a.verified = 1`;
  const params = [];
  if (city) { sql += ' AND a.city = ?'; params.push(city); }
  if (specialization && specialization !== 'All') { sql += ' AND a.specializations LIKE ?'; params.push(`%${specialization}%`); }
  if (search) { sql += ' AND (u.full_name LIKE ? OR a.specializations LIKE ? OR a.city LIKE ?)';
    params.push(`%${search}%`, `%${search}%`, `%${search}%`); }
  const orderBy = { rating: 'a.rating DESC', 'price-low': 'a.starting_fee ASC',
    'price-high': 'a.starting_fee DESC', exp: 'a.experience_years DESC' }[sort] || 'a.rating DESC';
  sql += ` ORDER BY ${orderBy}`;
  const rows = db.prepare(sql).all(...params);
  res.json({ advocates: rows, total: rows.length });
});

app.get('/api/advocates/:id', (req, res) => {
  const adv = db.prepare(`SELECT a.*, u.full_name, u.email FROM advocates a
    JOIN users u ON a.user_id = u.id WHERE a.id = ?`).get(req.params.id);
  if (!adv) return res.status(404).json({ error: 'Not found' });
  res.json({ advocate: adv, reviews: [] });
});

app.get('/api/advocates/recommend/ai', (req, res) => {
  const { case_type, city } = req.query;
  let sql = `SELECT a.*, u.full_name,
    (a.rating * 20 + a.experience_years * 2 - a.starting_fee/1000.0) as match_score
    FROM advocates a JOIN users u ON a.user_id = u.id WHERE a.verified = 1`;
  const params = [];
  if (case_type) { sql += ' AND a.specializations LIKE ?'; params.push(`%${case_type}%`); }
  if (city) { sql += ' AND a.city = ?'; params.push(city); }
  sql += ' ORDER BY match_score DESC LIMIT 5';
  res.json({ recommendations: db.prepare(sql).all(...params) });
});

// --- CASES ---
app.post('/api/cases', requireAuth, (req, res) => {
  const { case_type, title, description, city, budget_min, budget_max, urgency } = req.body;
  const caseNo = 'VC-' + new Date().getFullYear() + '-' + Math.floor(10000 + Math.random() * 90000);
  const timeline = JSON.stringify([{title:'Case Posted', date: new Date().toISOString(), state:'done'}]);
  const r = db.prepare(`INSERT INTO cases (case_number, client_id, case_type, title, description, city, budget_min, budget_max, urgency, timeline)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(caseNo, req.user.id, case_type, title, description, city, budget_min, budget_max, urgency, timeline);
  res.json({ success: true, case: db.prepare('SELECT * FROM cases WHERE id = ?').get(r.lastInsertRowid) });
});

app.get('/api/cases/mine', requireAuth, (req, res) => {
  const cases = db.prepare(`SELECT c.*, u.full_name as advocate_name FROM cases c
    LEFT JOIN advocates a ON c.advocate_id = a.id
    LEFT JOIN users u ON a.user_id = u.id
    WHERE c.client_id = ? ORDER BY c.created_at DESC`).all(req.user.id);
  const withMilestones = cases.map(c => ({
    ...c, timeline: JSON.parse(c.timeline || '[]'),
    milestones: db.prepare('SELECT * FROM escrow_milestones WHERE case_id = ? ORDER BY sequence_order').all(c.id)
  }));
  res.json({ cases: withMilestones });
});

app.post('/api/cases/:id/hire', requireAuth, (req, res) => {
  const { advocate_id, total_fee } = req.body;
  const platformFee = total_fee * 0.05;
  db.prepare(`UPDATE cases SET advocate_id = ?, status = 'hired', total_fee = ?, platform_fee = ?
    WHERE id = ? AND client_id = ?`).run(advocate_id, total_fee, platformFee, req.params.id, req.user.id);

  const milestones = [
    {name:'Initial Consultation', pct:25},
    {name:'Documentation & Filing', pct:35},
    {name:'Hearing Representation', pct:30},
    {name:'Case Closure', pct:10}
  ];
  milestones.forEach((m, i) => {
    db.prepare(`INSERT INTO escrow_milestones (case_id, milestone_name, amount, percentage, sequence_order, status)
      VALUES (?, ?, ?, ?, ?, ?)`).run(req.params.id, m.name, total_fee * m.pct / 100, m.pct, i + 1, i === 0 ? 'escrow' : 'locked');
  });
  res.json({ success: true });
});

// --- ESCROW (MOCK RAZORPAY) ---
app.post('/api/escrow/order', requireAuth, (req, res) => {
  const ms = db.prepare('SELECT * FROM escrow_milestones WHERE id = ?').get(req.body.milestone_id);
  if (!ms) return res.status(404).json({ error: 'Not found' });
  res.json({
    order_id: 'order_mock_' + Date.now(),
    amount: ms.amount * 100,
    currency: 'INR',
    key_id: 'rzp_test_mock',
    mock: true
  });
});

app.post('/api/escrow/verify', requireAuth, (req, res) => {
  db.prepare(`UPDATE escrow_milestones SET status = 'escrow', paid_at = CURRENT_TIMESTAMP WHERE id = ?`).run(req.body.milestone_id);
  res.json({ success: true });
});

app.post('/api/escrow/release/:id', requireAuth, (req, res) => {
  const ms = db.prepare('SELECT * FROM escrow_milestones WHERE id = ?').get(req.params.id);
  if (!ms) return res.status(404).json({ error: 'Not found' });
  db.prepare(`UPDATE escrow_milestones SET status = 'released', released_at = CURRENT_TIMESTAMP WHERE id = ?`).run(req.params.id);
  // Unlock next milestone
  db.prepare(`UPDATE escrow_milestones SET status = 'escrow' WHERE case_id = ? AND sequence_order = ? AND status = 'locked'`)
    .run(ms.case_id, ms.sequence_order + 1);
  res.json({ success: true, released: ms.amount * 0.95, commission: ms.amount * 0.05 });
});

app.get('/api/escrow/summary', requireAuth, (req, res) => {
  const r = db.prepare(`SELECT
    COALESCE(SUM(CASE WHEN m.status='escrow' THEN m.amount ELSE 0 END),0) as in_escrow,
    COALESCE(SUM(CASE WHEN m.status='released' THEN m.amount ELSE 0 END),0) as released,
    COALESCE(SUM(CASE WHEN m.status='locked' THEN m.amount ELSE 0 END),0) as locked
    FROM escrow_milestones m JOIN cases c ON m.case_id = c.id WHERE c.client_id = ?`).get(req.user.id);
  res.json({ summary: r });
});

// --- CHAT ---
app.get('/api/chat/:case_id', requireAuth, (req, res) => {
  const msgs = db.prepare(`SELECT m.*, u.full_name as sender_name FROM chat_messages m
    JOIN users u ON m.sender_id = u.id WHERE m.case_id = ? ORDER BY m.created_at ASC`).all(req.params.case_id);
  res.json({ messages: msgs });
});

app.post('/api/chat/:case_id', requireAuth, (req, res) => {
  const r = db.prepare(`INSERT INTO chat_messages (case_id, sender_id, receiver_id, message) VALUES (?, ?, ?, ?)`)
    .run(req.params.case_id, req.user.id, req.body.receiver_id || 1, req.body.message);
  const msg = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(r.lastInsertRowid);
  io.to('case_' + req.params.case_id).emit('chat:new', msg);
  res.json({ message: msg });
});

// --- ADMIN ---
app.get('/api/admin/metrics', (req, res) => {
  const m = db.prepare(`SELECT
    (SELECT COALESCE(SUM(amount),0) FROM escrow_milestones WHERE status='escrow') as escrow_held,
    (SELECT COALESCE(SUM(amount*0.05),0) FROM escrow_milestones WHERE status='released') as commission_earned,
    (SELECT COUNT(*) FROM advocates WHERE verification_status='pending') as pending_verifications,
    (SELECT COUNT(*) FROM disputes WHERE status IN ('open','mediating')) as active_disputes,
    (SELECT COUNT(*) FROM users) as active_users,
    (SELECT COUNT(*) FROM cases) as cases_this_month`).get();
  res.json({ metrics: m });
});

app.get('/api/admin/revenue', (req, res) => {
  res.json({ data: [
    {day:'Mon', commission: 82000}, {day:'Tue', commission: 95000},
    {day:'Wed', commission: 78000}, {day:'Thu', commission: 124000},
    {day:'Fri', commission: 156000}, {day:'Sat', commission: 98000},
    {day:'Sun', commission: 112000}
  ]});
});

app.get('/api/admin/verifications', (req, res) => {
  const rows = db.prepare(`SELECT a.*, u.full_name, u.email FROM advocates a
    JOIN users u ON a.user_id = u.id WHERE a.verification_status = 'pending'
    ORDER BY a.created_at ASC`).all();
  res.json({ pending: rows });
});

app.post('/api/admin/verifications/:id/approve', (req, res) => {
  db.prepare(`UPDATE advocates SET verified = 1, verification_status = 'approved' WHERE id = ?`).run(req.params.id);
  res.json({ success: true });
});

app.post('/api/admin/verifications/:id/reject', (req, res) => {
  db.prepare(`UPDATE advocates SET verification_status = 'rejected' WHERE id = ?`).run(req.params.id);
  res.json({ success: true });
});

app.get('/api/admin/disputes', (req, res) => {
  const rows = db.prepare(`SELECT d.*, c.case_number, c.title as case_title, u.full_name as client_name
    FROM disputes d JOIN cases c ON d.case_id = c.id JOIN users u ON d.raised_by = u.id
    WHERE d.status IN ('open','mediating')`).all();
  res.json({ disputes: rows });
});

app.post('/api/admin/disputes/:id/resolve', (req, res) => {
  const s = req.body.action === 'refund' ? 'refunded' : req.body.action === 'mediate' ? 'mediating' : 'resolved';
  db.prepare(`UPDATE disputes SET status = ? WHERE id = ?`).run(s, req.params.id);
  res.json({ success: true });
});

app.get('/api/admin/subscriptions', (req, res) => {
  const rows = db.prepare(`SELECT s.*, u.full_name as advocate_name FROM subscriptions s
    JOIN advocates a ON s.advocate_id = a.id JOIN users u ON a.user_id = u.id`).all();
  res.json({ subscriptions: rows });
});

// --- HEALTH + ROOT ---
app.get('/api/health', (req, res) => res.json({ status: 'healthy', mode: 'local-dev', db: 'sqlite' }));
app.get('/api', (req, res) => res.json({
  name: 'VakilConnect Local API', version: '1.0.0', mode: 'dev',
  endpoints: ['/api/auth', '/api/advocates', '/api/cases', '/api/escrow', '/api/chat', '/api/admin']
}));

// Serve the frontend at root
app.get('/', (req, res) => res.sendFile(path.join(__dirname, '..', 'VakilConnect.html')));
app.get('/app', (req, res) => res.sendFile(path.join(__dirname, '..', 'VakilConnect.html')));

// ============ SOCKET.IO ============
io.on('connection', (socket) => {
  console.log('  🔌 Socket connected:', socket.id);
  socket.on('case:join', ({ case_id }) => socket.join('case_' + case_id));
  socket.on('chat:send', ({ case_id, sender_id, receiver_id, message }) => {
    const r = db.prepare(`INSERT INTO chat_messages (case_id, sender_id, receiver_id, message) VALUES (?, ?, ?, ?)`)
      .run(case_id, sender_id || 2, receiver_id || 1, message);
    const msg = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(r.lastInsertRowid);
    io.to('case_' + case_id).emit('chat:new', msg);
  });
  socket.on('chat:typing', ({ case_id, typing }) => socket.to('case_' + case_id).emit('chat:typing', { typing }));
});

// ============ START ============
server.listen(PORT, () => {
  const count = db.prepare('SELECT COUNT(*) as n FROM advocates').get().n;
  console.log('');
  console.log('  ====================================================');
  console.log('    VakilConnect Local Dev Server');
  console.log('  ====================================================');
  console.log('    Server:    http://localhost:' + PORT);
  console.log('    Frontend:  http://localhost:' + PORT + '/app');
  console.log('    API docs:  http://localhost:' + PORT + '/api');
  console.log('    Database:  SQLite (' + count + ' advocates)');
  console.log('    Socket.io: Ready');
  console.log('  ====================================================');
  console.log('    Press Ctrl+C to stop');
  console.log('');
});

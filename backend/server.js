require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const { Server } = require('socket.io');

const authRoutes = require('./routes/auth');
const advocateRoutes = require('./routes/advocates');
const caseRoutes = require('./routes/cases');
const escrowRoutes = require('./routes/escrow');
const chatRoutes = require('./routes/chat');
const adminRoutes = require('./routes/admin');
const initSocket = require('./socket/chatHandler');

const app = express();
const server = http.createServer(app);

// ============ MIDDLEWARE ============
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL || '*', credentials: true }));
app.use(morgan('dev'));
app.use('/api/escrow/webhook', express.raw({ type: 'application/json' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Rate limiting
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, max: 20 }));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, max: 500 }));

// ============ SOCKET.IO ============
const io = new Server(server, {
  cors: { origin: process.env.FRONTEND_URL || '*', credentials: true },
  pingTimeout: 60000
});
app.set('io', io);
initSocket(io);

// ============ ROUTES ============
app.get('/', (req, res) => res.json({
  name: 'VakilConnect API',
  version: '1.0.0',
  status: 'running',
  endpoints: {
    auth: '/api/auth',
    advocates: '/api/advocates',
    cases: '/api/cases',
    escrow: '/api/escrow',
    chat: '/api/chat',
    admin: '/api/admin'
  }
}));

app.get('/health', (req, res) => res.json({ status: 'healthy', timestamp: Date.now() }));

app.use('/api/auth', authRoutes);
app.use('/api/advocates', advocateRoutes);
app.use('/api/cases', caseRoutes);
app.use('/api/escrow', escrowRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/admin', adminRoutes);

// 404
app.use((req, res) => res.status(404).json({ error: 'Endpoint not found' }));

// Error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// ============ START ============
const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`
  ╔════════════════════════════════════════╗
  ║   🇮🇳  VakilConnect API                  ║
  ║   🚀  Server running on port ${PORT}      ║
  ║   📡  Socket.io ready                    ║
  ║   🗄️   Environment: ${(process.env.NODE_ENV || 'development').padEnd(19)}║
  ╚════════════════════════════════════════╝
  `);
});

module.exports = { app, server, io };

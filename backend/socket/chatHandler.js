const jwt = require('jsonwebtoken');
const db = require('../config/database');

function initSocket(io) {
  // Authenticate socket connections
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('No token'));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = decoded.userId;
      next();
    } catch (err) {
      next(new Error('Auth failed'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`Socket connected: user_${socket.userId}`);
    socket.join(`user_${socket.userId}`);

    // Join a case room
    socket.on('case:join', async ({ case_id }) => {
      const { rows } = await db.query(
        `SELECT 1 FROM cases c
         LEFT JOIN advocates a ON c.advocate_id = a.id
         WHERE c.id = $1 AND (c.client_id = $2 OR a.user_id = $2)`,
        [case_id, socket.userId]
      );
      if (rows[0]) {
        socket.join(`case_${case_id}`);
        socket.emit('case:joined', { case_id });
      }
    });

    // Send a message
    socket.on('chat:send', async ({ case_id, message, attachment_url }) => {
      try {
        const { rows: caseData } = await db.query(
          `SELECT c.client_id, a.user_id as advocate_user_id
           FROM cases c LEFT JOIN advocates a ON c.advocate_id = a.id
           WHERE c.id = $1`,
          [case_id]
        );
        if (!caseData[0]) return socket.emit('error', { message: 'Case not found' });

        const receiverId = socket.userId === caseData[0].client_id
          ? caseData[0].advocate_user_id
          : caseData[0].client_id;

        const { rows } = await db.query(
          `INSERT INTO chat_messages (case_id, sender_id, receiver_id, message, attachment_url)
           VALUES ($1, $2, $3, $4, $5) RETURNING *`,
          [case_id, socket.userId, receiverId, message, attachment_url]
        );

        // Broadcast to case room
        io.to(`case_${case_id}`).emit('chat:new', rows[0]);
        // Also notify receiver even if not in case room
        io.to(`user_${receiverId}`).emit('chat:notification', {
          case_id, preview: message.slice(0, 50), from: socket.userId
        });
      } catch (err) {
        console.error(err);
        socket.emit('error', { message: 'Send failed' });
      }
    });

    // Typing indicator
    socket.on('chat:typing', ({ case_id, typing }) => {
      socket.to(`case_${case_id}`).emit('chat:typing', { user_id: socket.userId, typing });
    });

    // Mark read
    socket.on('chat:read', async ({ case_id }) => {
      await db.query(
        `UPDATE chat_messages SET read_at = NOW()
         WHERE case_id = $1 AND receiver_id = $2 AND read_at IS NULL`,
        [case_id, socket.userId]
      );
      io.to(`case_${case_id}`).emit('chat:read', { case_id, by: socket.userId });
    });

    socket.on('disconnect', () => {
      console.log(`Socket disconnected: user_${socket.userId}`);
    });
  });
}

module.exports = initSocket;

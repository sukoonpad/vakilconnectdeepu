const express = require('express');
const db = require('../config/database');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

/**
 * GET /api/chat/:case_id — all messages for a case
 */
router.get('/:case_id', requireAuth, async (req, res) => {
  try {
    // Verify user is part of this case
    const { rows: access } = await db.query(
      `SELECT 1 FROM cases c
       LEFT JOIN advocates a ON c.advocate_id = a.id
       WHERE c.id = $1 AND (c.client_id = $2 OR a.user_id = $2)`,
      [req.params.case_id, req.user.id]
    );
    if (!access[0]) return res.status(403).json({ error: 'Forbidden' });

    const { rows } = await db.query(
      `SELECT m.*, u.full_name as sender_name
       FROM chat_messages m JOIN users u ON m.sender_id = u.id
       WHERE m.case_id = $1 ORDER BY m.created_at ASC`,
      [req.params.case_id]
    );

    // Mark as read
    await db.query(
      `UPDATE chat_messages SET read_at = NOW()
       WHERE case_id = $1 AND receiver_id = $2 AND read_at IS NULL`,
      [req.params.case_id, req.user.id]
    );

    res.json({ messages: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

/**
 * POST /api/chat/:case_id — send message (fallback if not using socket)
 */
router.post('/:case_id', requireAuth, async (req, res) => {
  const { message, attachment_url, message_type = 'text' } = req.body;
  try {
    const { rows: caseData } = await db.query(
      `SELECT c.client_id, a.user_id as advocate_user_id
       FROM cases c LEFT JOIN advocates a ON c.advocate_id = a.id
       WHERE c.id = $1`,
      [req.params.case_id]
    );
    if (!caseData[0]) return res.status(404).json({ error: 'Case not found' });

    const receiverId = req.user.id === caseData[0].client_id
      ? caseData[0].advocate_user_id
      : caseData[0].client_id;

    const { rows } = await db.query(
      `INSERT INTO chat_messages (case_id, sender_id, receiver_id, message, attachment_url, message_type)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [req.params.case_id, req.user.id, receiverId, message, attachment_url, message_type]
    );

    // Emit via socket.io to receiver
    const io = req.app.get('io');
    if (io) io.to(`user_${receiverId}`).emit('chat:new', rows[0]);

    res.status(201).json({ message: rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Send failed' });
  }
});

/**
 * GET /api/chat/unread/count
 */
router.get('/unread/count', requireAuth, async (req, res) => {
  const { rows } = await db.query(
    `SELECT COUNT(*) as count FROM chat_messages
     WHERE receiver_id = $1 AND read_at IS NULL`,
    [req.user.id]
  );
  res.json({ unread: parseInt(rows[0].count) });
});

module.exports = router;

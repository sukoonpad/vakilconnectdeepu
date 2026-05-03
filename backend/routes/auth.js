const express = require('express');
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const db = require('../config/database');
const { signToken, requireAuth } = require('../middleware/auth');

const router = express.Router();

// Generate 6-digit OTP
const genOtp = () => Math.floor(100000 + Math.random() * 900000).toString();

/**
 * POST /api/auth/send-otp
 * Body: { identifier: email_or_phone }
 */
router.post('/send-otp',
  body('identifier').notEmpty().withMessage('Email or phone required'),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { identifier } = req.body;
    const otp = genOtp();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 mins

    try {
      await db.query(
        'INSERT INTO otps (identifier, otp_code, expires_at) VALUES ($1, $2, $3)',
        [identifier, otp, expiresAt]
      );

      // TODO: integrate Twilio/SMTP to actually send
      // await sendSMS(identifier, `Your VakilConnect OTP is: ${otp}`);
      // await sendEmail(identifier, 'VakilConnect OTP', `Your OTP is ${otp}`);

      res.json({
        success: true,
        message: 'OTP sent successfully',
        ...(process.env.NODE_ENV === 'development' && { debug_otp: otp })
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Failed to send OTP' });
    }
  }
);

/**
 * POST /api/auth/verify-otp
 * Body: { identifier, otp, full_name?, role? }
 */
router.post('/verify-otp',
  body('identifier').notEmpty(),
  body('otp').isLength({ min: 6, max: 6 }),
  async (req, res) => {
    const { identifier, otp, full_name, role = 'client' } = req.body;

    try {
      const { rows } = await db.query(
        `SELECT * FROM otps WHERE identifier = $1 AND otp_code = $2
         AND expires_at > NOW() AND verified = FALSE
         ORDER BY created_at DESC LIMIT 1`,
        [identifier, otp]
      );

      if (!rows[0]) return res.status(400).json({ error: 'Invalid or expired OTP' });

      await db.query('UPDATE otps SET verified = TRUE WHERE id = $1', [rows[0].id]);

      const isEmail = identifier.includes('@');
      const field = isEmail ? 'email' : 'phone';

      let { rows: userRows } = await db.query(
        `SELECT * FROM users WHERE ${field} = $1`,
        [identifier]
      );

      let user = userRows[0];
      if (!user) {
        const { rows: newUser } = await db.query(
          `INSERT INTO users (${field}, full_name, role) VALUES ($1, $2, $3) RETURNING *`,
          [identifier, full_name || identifier.split('@')[0], role]
        );
        user = newUser[0];
      }

      const token = signToken(user.id);
      res.json({
        success: true,
        token,
        user: {
          id: user.id, email: user.email, phone: user.phone,
          full_name: user.full_name, role: user.role, kyc_verified: user.kyc_verified
        }
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'OTP verification failed' });
    }
  }
);

/**
 * GET /api/auth/me
 */
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

/**
 * POST /api/auth/logout
 */
router.post('/logout', requireAuth, (req, res) => {
  // With JWT, logout is client-side (delete token). Optionally add to blacklist table.
  res.json({ success: true });
});

module.exports = router;

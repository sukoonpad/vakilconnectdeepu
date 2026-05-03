const express = require('express');
const db = require('../config/database');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// All admin routes require admin role
router.use(requireAuth, requireRole('admin'));

/**
 * GET /api/admin/metrics — dashboard KPIs
 */
router.get('/metrics', async (req, res) => {
  try {
    const { rows } = await db.query(`
      SELECT
        (SELECT COALESCE(SUM(amount),0) FROM escrow_milestones WHERE status='escrow') as escrow_held,
        (SELECT COALESCE(SUM(amount),0) FROM escrow_transactions WHERE type='commission') as commission_earned,
        (SELECT COUNT(*) FROM advocates WHERE verification_status='pending') as pending_verifications,
        (SELECT COUNT(*) FROM disputes WHERE status IN ('open','mediating')) as active_disputes,
        (SELECT COUNT(DISTINCT user_id) FROM (
          SELECT user_id FROM advocates
          UNION SELECT id as user_id FROM users WHERE role='client'
        ) s) as active_users,
        (SELECT COUNT(*) FROM cases WHERE created_at >= date_trunc('month', NOW())) as cases_this_month
    `);
    res.json({ metrics: rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch metrics' });
  }
});

/**
 * GET /api/admin/revenue?days=7
 */
router.get('/revenue', async (req, res) => {
  const days = parseInt(req.query.days) || 7;
  try {
    const { rows } = await db.query(
      `SELECT DATE(created_at) as day,
              SUM(CASE WHEN type='commission' THEN amount ELSE 0 END) as commission,
              SUM(CASE WHEN type='deposit' THEN amount ELSE 0 END) as deposits
       FROM escrow_transactions
       WHERE created_at >= NOW() - ($1 || ' days')::INTERVAL
       GROUP BY DATE(created_at)
       ORDER BY day`,
      [days]
    );
    res.json({ data: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * GET /api/admin/verifications — pending queue
 */
router.get('/verifications', async (req, res) => {
  const { rows } = await db.query(
    `SELECT a.*, u.full_name, u.email, u.phone,
            v.bar_certificate_url, v.pan_card_url, v.submitted_at
     FROM advocates a
     JOIN users u ON a.user_id = u.id
     LEFT JOIN advocate_verifications v ON a.id = v.advocate_id
     WHERE a.verification_status = 'pending'
     ORDER BY a.created_at ASC`
  );
  res.json({ pending: rows });
});

/**
 * POST /api/admin/verifications/:id/approve
 */
router.post('/verifications/:id/approve', async (req, res) => {
  try {
    await db.query(
      `UPDATE advocates SET verified = TRUE, verification_status = 'approved' WHERE id = $1`,
      [req.params.id]
    );
    await db.query(
      `UPDATE advocate_verifications SET status = 'approved', reviewed_at = NOW(), reviewed_by = $1 WHERE advocate_id = $2`,
      [req.user.id, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * POST /api/admin/verifications/:id/reject
 */
router.post('/verifications/:id/reject', async (req, res) => {
  const { reason } = req.body;
  try {
    await db.query(
      `UPDATE advocates SET verification_status = 'rejected' WHERE id = $1`,
      [req.params.id]
    );
    await db.query(
      `UPDATE advocate_verifications
       SET status = 'rejected', reviewed_at = NOW(), reviewed_by = $1, rejection_reason = $2
       WHERE advocate_id = $3`,
      [req.user.id, reason, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * GET /api/admin/disputes
 */
router.get('/disputes', async (req, res) => {
  const { rows } = await db.query(
    `SELECT d.*, c.case_number, c.title as case_title, c.total_fee,
            u.full_name as client_name, ua.full_name as advocate_name
     FROM disputes d
     JOIN cases c ON d.case_id = c.id
     JOIN users u ON c.client_id = u.id
     LEFT JOIN advocates a ON c.advocate_id = a.id
     LEFT JOIN users ua ON a.user_id = ua.id
     WHERE d.status IN ('open','mediating')
     ORDER BY d.created_at DESC`
  );
  res.json({ disputes: rows });
});

/**
 * POST /api/admin/disputes/:id/resolve
 */
router.post('/disputes/:id/resolve', async (req, res) => {
  const { action, resolution } = req.body; // action: 'refund' | 'mediate' | 'closed'
  try {
    await db.query(
      `UPDATE disputes SET status = $1, resolution = $2, resolved_by = $3, resolved_at = NOW()
       WHERE id = $4`,
      [action === 'refund' ? 'refunded' : action === 'mediate' ? 'mediating' : 'resolved',
       resolution, req.user.id, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

/**
 * GET /api/admin/subscriptions
 */
router.get('/subscriptions', async (req, res) => {
  const { rows } = await db.query(
    `SELECT s.*, u.full_name as advocate_name
     FROM subscriptions s
     JOIN advocates a ON s.advocate_id = a.id
     JOIN users u ON a.user_id = u.id
     ORDER BY s.mrr DESC`
  );
  res.json({ subscriptions: rows });
});

module.exports = router;

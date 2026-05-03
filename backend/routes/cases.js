const express = require('express');
const db = require('../config/database');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

const DEFAULT_MILESTONES = [
  { name: 'Initial Consultation', percentage: 25 },
  { name: 'Documentation & Filing', percentage: 35 },
  { name: 'Hearing / Representation', percentage: 30 },
  { name: 'Case Closure', percentage: 10 }
];

/**
 * POST /api/cases — create new case
 */
router.post('/', requireAuth, async (req, res) => {
  const { case_type, title, description, city, budget_min, budget_max, urgency } = req.body;
  try {
    const { rows } = await db.query(
      `INSERT INTO cases (client_id, case_type, title, description, city, budget_min, budget_max, urgency, timeline)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [req.user.id, case_type, title, description, city, budget_min, budget_max, urgency,
       JSON.stringify([{ title: 'Case Posted', date: new Date().toISOString(), state: 'done' }])]
    );
    res.status(201).json({ success: true, case: rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create case' });
  }
});

/**
 * GET /api/cases/mine — current user's cases
 */
router.get('/mine', requireAuth, async (req, res) => {
  const { status } = req.query;
  try {
    const where = req.user.role === 'advocate'
      ? `c.advocate_id = (SELECT id FROM advocates WHERE user_id = $1)`
      : `c.client_id = $1`;

    let q = `SELECT c.*, u.full_name as client_name,
             ua.full_name as advocate_name
             FROM cases c
             JOIN users u ON c.client_id = u.id
             LEFT JOIN advocates a ON c.advocate_id = a.id
             LEFT JOIN users ua ON a.user_id = ua.id
             WHERE ${where}`;
    const params = [req.user.id];
    if (status) { q += ` AND c.status = $2`; params.push(status); }
    q += ` ORDER BY c.created_at DESC`;

    const { rows } = await db.query(q, params);
    res.json({ cases: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch cases' });
  }
});

/**
 * GET /api/cases/:id — case with milestones & timeline
 */
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT c.*, u.full_name as client_name, ua.full_name as advocate_name
       FROM cases c JOIN users u ON c.client_id = u.id
       LEFT JOIN advocates a ON c.advocate_id = a.id
       LEFT JOIN users ua ON a.user_id = ua.id
       WHERE c.id = $1`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Case not found' });

    const { rows: milestones } = await db.query(
      `SELECT * FROM escrow_milestones WHERE case_id = $1 ORDER BY sequence_order`,
      [req.params.id]
    );

    res.json({ case: rows[0], milestones });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch case' });
  }
});

/**
 * POST /api/cases/:id/hire — hire advocate + create milestones
 */
router.post('/:id/hire', requireAuth, async (req, res) => {
  const { advocate_id, total_fee } = req.body;
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const platformFee = total_fee * (parseInt(process.env.PLATFORM_COMMISSION_PCT || 5) / 100);

    const { rows: caseRows } = await client.query(
      `UPDATE cases SET advocate_id = $1, status = 'hired', total_fee = $2, platform_fee = $3
       WHERE id = $4 AND client_id = $5 RETURNING *`,
      [advocate_id, total_fee, platformFee, req.params.id, req.user.id]
    );
    if (!caseRows[0]) throw new Error('Case not found or unauthorized');

    // Create milestones
    for (let i = 0; i < DEFAULT_MILESTONES.length; i++) {
      const m = DEFAULT_MILESTONES[i];
      const amt = Math.round(total_fee * m.percentage / 100);
      await client.query(
        `INSERT INTO escrow_milestones (case_id, milestone_name, amount, percentage, sequence_order, status)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [req.params.id, m.name, amt, m.percentage, i + 1, i === 0 ? 'escrow' : 'locked']
      );
    }

    // Append to timeline
    await client.query(
      `UPDATE cases SET timeline = timeline || $1::jsonb WHERE id = $2`,
      [JSON.stringify([{ title: 'Advocate Hired', date: new Date().toISOString(), state: 'done' }]), req.params.id]
    );

    await client.query('COMMIT');
    res.json({ success: true, case: caseRows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: err.message || 'Hire failed' });
  } finally {
    client.release();
  }
});

/**
 * POST /api/cases/:id/timeline — add timeline event
 */
router.post('/:id/timeline', requireAuth, async (req, res) => {
  const { title, state = 'done' } = req.body;
  try {
    await db.query(
      `UPDATE cases SET timeline = timeline || $1::jsonb WHERE id = $2`,
      [JSON.stringify([{ title, date: new Date().toISOString(), state }]), req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Update failed' });
  }
});

module.exports = router;

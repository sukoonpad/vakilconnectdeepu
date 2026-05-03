const express = require('express');
const db = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const { createOrder, verifySignature, verifyWebhook, releasePayout } = require('../config/razorpay');

const router = express.Router();

/**
 * POST /api/escrow/order
 * Create Razorpay order for a milestone payment
 */
router.post('/order', requireAuth, async (req, res) => {
  const { milestone_id } = req.body;
  try {
    const { rows } = await db.query(
      `SELECT m.*, c.client_id FROM escrow_milestones m
       JOIN cases c ON m.case_id = c.id WHERE m.id = $1`,
      [milestone_id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Milestone not found' });
    if (rows[0].client_id !== req.user.id) return res.status(403).json({ error: 'Forbidden' });

    const order = await createOrder(rows[0].amount, rows[0].case_id, milestone_id);

    await db.query(
      `UPDATE escrow_milestones SET razorpay_order_id = $1 WHERE id = $2`,
      [order.id, milestone_id]
    );

    res.json({
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      key_id: process.env.RAZORPAY_KEY_ID
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Order creation failed' });
  }
});

/**
 * POST /api/escrow/verify
 * Verify Razorpay payment and mark milestone as in-escrow
 */
router.post('/verify', requireAuth, async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, milestone_id } = req.body;

  if (!verifySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
    return res.status(400).json({ error: 'Invalid signature' });
  }

  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      `UPDATE escrow_milestones
       SET status = 'escrow', razorpay_payment_id = $1, paid_at = NOW()
       WHERE id = $2 AND razorpay_order_id = $3 RETURNING *`,
      [razorpay_payment_id, milestone_id, razorpay_order_id]
    );

    if (!rows[0]) throw new Error('Milestone not found');

    await client.query(
      `INSERT INTO escrow_transactions (milestone_id, case_id, type, amount, razorpay_id, status)
       VALUES ($1, $2, 'deposit', $3, $4, 'success')`,
      [milestone_id, rows[0].case_id, rows[0].amount, razorpay_payment_id]
    );

    // Auto-progress case status
    await client.query(
      `UPDATE cases SET status = 'in_progress' WHERE id = $1 AND status = 'hired'`,
      [rows[0].case_id]
    );

    await client.query('COMMIT');
    res.json({ success: true, milestone: rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Verification failed' });
  } finally {
    client.release();
  }
});

/**
 * POST /api/escrow/release/:milestone_id
 * Client approves milestone → funds released to advocate
 */
router.post('/release/:milestone_id', requireAuth, async (req, res) => {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      `SELECT m.*, c.client_id, c.advocate_id, c.platform_fee
       FROM escrow_milestones m JOIN cases c ON m.case_id = c.id
       WHERE m.id = $1 FOR UPDATE`,
      [req.params.milestone_id]
    );

    const ms = rows[0];
    if (!ms) throw new Error('Milestone not found');
    if (ms.client_id !== req.user.id) throw new Error('Only client can release funds');
    if (ms.status !== 'escrow') throw new Error('Milestone not in escrow');

    const platformCut = ms.amount * (parseInt(process.env.PLATFORM_COMMISSION_PCT || 5) / 100);
    const advocateAmount = ms.amount - platformCut;

    // TODO: uncomment for real payout
    // await releasePayout(advocate_razorpay_account_id, advocateAmount);

    await client.query(
      `UPDATE escrow_milestones
       SET status = 'released', released_at = NOW(), approved_by = $1
       WHERE id = $2`,
      [req.user.id, req.params.milestone_id]
    );

    await client.query(
      `INSERT INTO escrow_transactions (milestone_id, case_id, type, amount, status, metadata)
       VALUES ($1, $2, 'release', $3, 'success', $4),
              ($1, $2, 'commission', $5, 'success', $6)`,
      [
        req.params.milestone_id, ms.case_id, advocateAmount,
        JSON.stringify({ to: 'advocate', advocate_id: ms.advocate_id }),
        platformCut,
        JSON.stringify({ to: 'platform' })
      ]
    );

    // Unlock next milestone
    await client.query(
      `UPDATE escrow_milestones SET status = 'escrow'
       WHERE case_id = $1 AND status = 'locked'
         AND sequence_order = (
           SELECT MIN(sequence_order) FROM escrow_milestones
           WHERE case_id = $1 AND status = 'locked'
         )`,
      [ms.case_id]
    );

    await client.query('COMMIT');
    res.json({ success: true, released: advocateAmount, commission: platformCut });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

/**
 * POST /api/escrow/webhook — Razorpay webhook
 */
router.post('/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  const signature = req.headers['x-razorpay-signature'];
  if (!verifyWebhook(req.body, signature)) {
    return res.status(400).send('Invalid signature');
  }
  const event = JSON.parse(req.body);
  console.log('Webhook event:', event.event);
  // Handle payment.captured, payment.failed, refund.processed, etc.
  res.json({ received: true });
});

/**
 * GET /api/escrow/summary — user's escrow summary
 */
router.get('/summary', requireAuth, async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT
         COALESCE(SUM(CASE WHEN m.status = 'escrow' THEN m.amount ELSE 0 END), 0) as in_escrow,
         COALESCE(SUM(CASE WHEN m.status = 'released' THEN m.amount ELSE 0 END), 0) as released,
         COALESCE(SUM(CASE WHEN m.status = 'locked' THEN m.amount ELSE 0 END), 0) as locked
       FROM escrow_milestones m JOIN cases c ON m.case_id = c.id
       WHERE c.client_id = $1`,
      [req.user.id]
    );
    res.json({ summary: rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed' });
  }
});

module.exports = router;

const express = require('express');
const db = require('../config/database');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

/**
 * GET /api/advocates
 * Query: city, specialization, search, sort, page, limit
 */
router.get('/', async (req, res) => {
  const { city, specialization, search, sort = 'rating', page = 1, limit = 20 } = req.query;
  const offset = (page - 1) * limit;

  let where = ['a.verified = TRUE'];
  let params = [];
  let p = 1;

  if (city) { where.push(`a.city ILIKE $${p++}`); params.push(city); }
  if (specialization && specialization !== 'All') {
    where.push(`$${p++} = ANY(a.specializations)`);
    params.push(specialization);
  }
  if (search) {
    where.push(`(u.full_name ILIKE $${p} OR a.city ILIKE $${p} OR EXISTS (SELECT 1 FROM unnest(a.specializations) s WHERE s ILIKE $${p}))`);
    params.push(`%${search}%`);
    p++;
  }

  const orderBy = {
    rating: 'a.rating DESC, a.total_reviews DESC',
    'price-low': 'a.starting_fee ASC',
    'price-high': 'a.starting_fee DESC',
    exp: 'a.experience_years DESC'
  }[sort] || 'a.rating DESC';

  try {
    const { rows } = await db.query(
      `SELECT a.*, u.full_name, u.profile_image, u.email
       FROM advocates a
       JOIN users u ON a.user_id = u.id
       WHERE ${where.join(' AND ')}
       ORDER BY ${orderBy}
       LIMIT $${p++} OFFSET $${p}`,
      [...params, limit, offset]
    );

    const { rows: countRows } = await db.query(
      `SELECT COUNT(*) FROM advocates a JOIN users u ON a.user_id = u.id
       WHERE ${where.join(' AND ')}`,
      params
    );

    res.json({
      advocates: rows,
      pagination: {
        total: parseInt(countRows[0].count),
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(countRows[0].count / limit)
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch advocates' });
  }
});

/**
 * GET /api/advocates/:id
 */
router.get('/:id', async (req, res) => {
  try {
    const { rows } = await db.query(
      `SELECT a.*, u.full_name, u.profile_image, u.email, u.phone
       FROM advocates a JOIN users u ON a.user_id = u.id
       WHERE a.id = $1`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Advocate not found' });

    const { rows: reviews } = await db.query(
      `SELECT r.*, u.full_name as client_name
       FROM reviews r JOIN users u ON r.client_id = u.id
       WHERE r.advocate_id = $1 ORDER BY r.created_at DESC LIMIT 20`,
      [req.params.id]
    );

    res.json({ advocate: rows[0], reviews });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch advocate' });
  }
});

/**
 * POST /api/advocates/register
 * Advocate self-registration (submits for verification)
 */
router.post('/register', requireAuth, async (req, res) => {
  const { bar_council_id, specializations, city, state, experience_years, languages, bio, starting_fee } = req.body;

  try {
    await db.query('UPDATE users SET role = $1 WHERE id = $2', ['advocate', req.user.id]);

    const { rows } = await db.query(
      `INSERT INTO advocates (user_id, bar_council_id, specializations, city, state, experience_years, languages, bio, starting_fee)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [req.user.id, bar_council_id, specializations, city, state, experience_years, languages, bio, starting_fee]
    );

    res.status(201).json({ success: true, advocate: rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

/**
 * GET /api/advocates/recommend/ai
 * AI-powered recommendation based on case type + location
 */
router.get('/recommend/ai', requireAuth, async (req, res) => {
  const { case_type, city } = req.query;
  try {
    // Simplified scoring: rating * 20 + (exp years) * 2 - (fee/1000)
    const { rows } = await db.query(
      `SELECT a.*, u.full_name,
        (a.rating * 20 + a.experience_years * 2 - a.starting_fee/1000.0)::INT as match_score
       FROM advocates a JOIN users u ON a.user_id = u.id
       WHERE a.verified = TRUE
         AND ($1::text IS NULL OR $1 = ANY(a.specializations))
         AND ($2::text IS NULL OR a.city = $2)
       ORDER BY match_score DESC LIMIT 5`,
      [case_type || null, city || null]
    );
    res.json({ recommendations: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Recommendation failed' });
  }
});

module.exports = router;

# VakilConnect Backend

Production-ready Node.js backend for India's #1 legal marketplace.

## Tech Stack

- **Node.js + Express** — REST API
- **PostgreSQL 14+** — Relational database with UUID, JSONB, triggers
- **Socket.io** — Real-time chat and notifications
- **Razorpay** — Escrow payments + payouts + webhooks
- **JWT** — Stateless authentication with OTP login
- **Twilio / SMTP** — SMS and email OTP delivery

## Quick Start

```bash
# 1. Install dependencies
cd backend
npm install

# 2. Setup environment
cp .env.example .env
# Edit .env with your DB, Razorpay, Twilio credentials

# 3. Create database
createdb vakilconnect
npm run migrate

# 4. Seed sample data (8 advocates + test client + admin)
npm run seed

# 5. Start development server
npm run dev
```

Server runs on `http://localhost:4000`.

## API Endpoints

### Auth
- `POST /api/auth/send-otp` — Send OTP to email/phone
- `POST /api/auth/verify-otp` — Verify OTP, returns JWT
- `GET /api/auth/me` — Current user

### Advocates
- `GET /api/advocates` — List with filters (city, specialization, sort)
- `GET /api/advocates/:id` — Profile with reviews
- `POST /api/advocates/register` — Self-register as advocate
- `GET /api/advocates/recommend/ai` — AI-matched advocates

### Cases
- `POST /api/cases` — Post new case
- `GET /api/cases/mine` — User's cases
- `GET /api/cases/:id` — Case detail with milestones
- `POST /api/cases/:id/hire` — Hire advocate + auto-create milestones
- `POST /api/cases/:id/timeline` — Append timeline event

### Escrow
- `POST /api/escrow/order` — Create Razorpay order
- `POST /api/escrow/verify` — Verify payment signature
- `POST /api/escrow/release/:milestone_id` — Client approves release
- `POST /api/escrow/webhook` — Razorpay webhook handler
- `GET /api/escrow/summary` — User's escrow balance

### Chat (also via Socket.io)
- `GET /api/chat/:case_id` — Message history
- `POST /api/chat/:case_id` — Send message (HTTP fallback)

### Admin
- `GET /api/admin/metrics` — Dashboard KPIs
- `GET /api/admin/revenue?days=7` — Revenue chart data
- `GET /api/admin/verifications` — Pending queue
- `POST /api/admin/verifications/:id/approve|reject`
- `GET /api/admin/disputes` — Active disputes
- `POST /api/admin/disputes/:id/resolve`
- `GET /api/admin/subscriptions` — MRR by advocate

## Socket.io Events

```js
// Client
socket.emit('case:join', { case_id });
socket.emit('chat:send', { case_id, message });
socket.emit('chat:typing', { case_id, typing: true });
socket.emit('chat:read', { case_id });

// Server emits
socket.on('chat:new', (message) => { ... });
socket.on('chat:typing', ({ user_id, typing }) => { ... });
socket.on('chat:notification', ({ case_id, preview }) => { ... });
```

## Escrow Flow

```
1. Client hires advocate → 4 milestones auto-created:
   - Consultation (25%) → status: escrow (ready to pay)
   - Documentation (35%) → locked
   - Hearing (30%) → locked
   - Closure (10%) → locked

2. Client pays milestone 1 → Razorpay order → payment → verify → escrow

3. Advocate completes work → client approves:
   POST /api/escrow/release/:milestone_id
   - Advocate gets 95% payout via Razorpay Payouts API
   - Platform gets 5% commission
   - Next milestone auto-unlocks to 'escrow' status

4. Repeat until case closed.
```

## Database Triggers

- Auto-generate case numbers: `VC-2026-00001`
- Auto-update advocate rating when review added
- Auto-update `updated_at` on modification

## Production Checklist

- [ ] Set strong JWT_SECRET
- [ ] Use real Twilio + SMTP credentials
- [ ] Switch Razorpay keys from test to live
- [ ] Enable SSL (DATABASE_URL with `?ssl=true`)
- [ ] Setup Razorpay webhook in dashboard → `/api/escrow/webhook`
- [ ] Configure CORS origin to your actual frontend URL
- [ ] Add Sentry / DataDog for monitoring
- [ ] Setup cron for subscription renewal (Razorpay Subscriptions API)
- [ ] Add rate limiting per user (not just IP) for auth
- [ ] Backup strategy: daily pg_dump + weekly snapshots

## Deployment

**Recommended:** Railway, Render, or AWS ECS
**Database:** Supabase, Neon, or AWS RDS
**Storage:** Cloudflare R2 or AWS S3 (for document uploads)

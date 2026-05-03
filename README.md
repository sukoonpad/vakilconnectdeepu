# VakilConnect — India's Legal Marketplace

An online marketplace connecting clients with verified advocates across India. Built with zero external dependencies using only Node.js built-ins (`node:http`, `node:sqlite`, `node:crypto`).

> **Status:** Active development. Not yet production-ready. See the "Before Production" section below.

---

## Features

- OTP-based login (email-based one-time password)
- Advocate directory — browse verified lawyers by city, specialization, language
- Case posting — clients post legal queries, advocates respond with quotes
- Escrow wallet with milestone-based release (stub; real payment integration pending)
- Real-time chat between clients and advocates
- Admin dashboard — verification queue, disputes, platform metrics
- Zero npm dependencies — runs on pure Node.js 22.5+

---

## Quick Start (Local Development)

### Prerequisites

Node.js **22.5+** (required for built-in `node:sqlite`). Download from https://nodejs.org

### Windows

Double-click `START.bat`. It will auto-detect Node.js, launch the server on port 4000, and open your browser to http://localhost:4000/app.

### Mac / Linux

```bash
cd local-dev
node --experimental-sqlite server-nodeps.js
```

Then open http://localhost:4000/app.

### Diagnostic

If something doesn't work, run `CHECK.bat` (Windows) for a system diagnostic.

---

## Project Structure

```
.
├── VakilConnect.html        Frontend (single-file HTML + CSS + JS)
├── START.bat                Windows launcher (no npm install needed)
├── CHECK.bat                System diagnostic
├── local-dev/
│   ├── server-nodeps.js     Zero-dependency server (recommended)
│   ├── server.js            Legacy Express-based server
│   └── package.json         For the Express version if preferred
├── backend/                 Scaffold for future production backend
├── render.yaml              Render.com deploy config
└── README.md
```

---

## Architecture

- **Frontend:** `VakilConnect.html` — vanilla JS, no framework (~1,600 lines)
- **Backend:** `server-nodeps.js` — HTTP server, router, JWT auth, SQLite, all in one file
- **Database:** SQLite via `node:sqlite` (built into Node.js 22.5+), WAL mode
- **Auth:** Email OTP → JWT (HS256, 30-day expiry) via `node:crypto`

### API Endpoints

| Method | Path                       | Purpose                                |
|--------|----------------------------|----------------------------------------|
| GET    | /api/health                | Health check                           |
| POST   | /api/auth/request-otp      | Request OTP (dev returns fixed 123456) |
| POST   | /api/auth/verify-otp       | Verify OTP, get JWT                    |
| GET    | /api/advocates             | List verified advocates with filters   |
| GET    | /api/advocates/:id         | Advocate profile                       |
| POST   | /api/cases                 | Post a new case (auth required)        |
| GET    | /api/cases/mine            | My cases (client or advocate view)     |
| POST   | /api/cases/:id/responses   | Advocate submits a quote               |
| POST   | /api/escrow/deposit        | Fund escrow wallet                     |
| GET    | /api/admin/pending         | Admin — pending advocate verifications |

---

## Deployment

### Option 1 — Render.com (recommended, free tier)

1. Push this repo to GitHub (see instructions below).
2. Sign up at https://render.com with your GitHub account.
3. **New → Web Service** → select this repo. Render auto-detects `render.yaml` and deploys.
4. You'll get a URL like `https://vakilconnect.onrender.com`.

### Option 2 — Railway.app

Connect your GitHub repo at https://railway.app — it detects Node.js and deploys automatically.

### Option 3 — Self-hosted VPS

Any Ubuntu VPS (DigitalOcean, Hetzner, AWS EC2) with Node.js 22.5+, behind nginx for SSL.

---

## Push to GitHub

```bash
# One-time setup (replace with your GitHub username and repo name)
git remote add origin https://github.com/<YOUR_USERNAME>/vakilconnect.git
git branch -M main
git push -u origin main
```

---

## Before Production

This project is **not yet production-ready**. Before launching publicly:

- Replace hardcoded OTP `123456` with real SMS/Email delivery (MSG91, Fast2SMS, Twilio)
- Integrate real payment gateway (Razorpay or Cashfree) for escrow — requires business account
- Migrate from SQLite to PostgreSQL for scale
- Consult a lawyer regarding Bar Council of India Rule 36 (advertising legal services)
- Write Privacy Policy, Terms of Service, and Refund Policy (required by payment gateways and Play Store)
- Enable SSL (free via Render/Railway, or Let's Encrypt for self-hosted)
- Add rate limiting to auth endpoints to prevent OTP abuse
- Set up error monitoring (Sentry) and uptime monitoring

---

## License

Proprietary — all rights reserved. See [LICENSE](LICENSE).

## Contact

Deepu · sukoonpad@gmail.com

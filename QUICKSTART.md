# VakilConnect — Quick Start Guide

Apne computer par poora VakilConnect chalane ke 2 tareeke hain.

---

## 🚀 Method 1: Sirf Frontend Dekhne Ke Liye (30 seconds)

Bas double-click karo `VakilConnect.html` — browser mein khul jayega, sab interactive features chalenge (search, filters, chat, admin panel, modals — sab kuch).

**Koi installation zarurat nahi.**

---

## 🔥 Method 2: Poora Full-Stack App (Backend + Frontend + Database)

### Windows Users:
1. **Ek baar Node.js install karo** (sirf pehli baar):
   - https://nodejs.org/ — LTS version download karo
   - Install karo (Next → Next → Finish)

2. **Double-click karo `START.bat`**
   - Pehli baar: dependencies install hongi (~1 minute)
   - Server start hoga port 4000 par
   - Browser automatically khulega → http://localhost:4000/app

### Mac / Linux Users:
```bash
chmod +x start.sh
./start.sh
```

---

## 🎯 Kya Kya Chalega?

Jab server chal raha hoga, aap test kar sakte ho:

### Frontend (http://localhost:4000/app)
- Poora interactive app — sab features working
- 12 advocates, search, filters, chat, admin panel

### Backend APIs (http://localhost:4000/api)
Aap browser mein ya Postman mein in APIs ko test kar sakte ho:

```bash
# Advocates list
GET  http://localhost:4000/api/advocates

# Ek advocate ki detail
GET  http://localhost:4000/api/advocates/1

# AI recommendation
GET  http://localhost:4000/api/advocates/recommend/ai?case_type=Court Marriage&city=Delhi

# Admin metrics
GET  http://localhost:4000/api/admin/metrics

# Revenue chart
GET  http://localhost:4000/api/admin/revenue

# Pending verifications
GET  http://localhost:4000/api/admin/verifications

# Disputes
GET  http://localhost:4000/api/admin/disputes

# Health check
GET  http://localhost:4000/api/health
```

### OTP Login Test
```bash
# Step 1: OTP bhejo (console mein OTP print hoga)
curl -X POST http://localhost:4000/api/auth/send-otp \
  -H "Content-Type: application/json" \
  -d "{\"identifier\":\"test@example.com\"}"

# Step 2: OTP verify karo (response se JWT token lo)
curl -X POST http://localhost:4000/api/auth/verify-otp \
  -H "Content-Type: application/json" \
  -d "{\"identifier\":\"test@example.com\",\"otp\":\"123456\"}"
```

### Socket.io Chat (Real-time)
Frontend automatically connect hoga `ws://localhost:4000` se. Alag browser tabs mein open karke chat test kar sakte ho.

---

## 📂 File Structure

```
Mission Advocate project/
├── VakilConnect.html        ← Frontend (standalone, open directly)
├── START.bat                ← Windows one-click launcher
├── start.sh                 ← Mac/Linux launcher
├── QUICKSTART.md            ← Yeh file
│
├── local-dev/               ← Zero-config local server
│   ├── server.js            ← SQLite + Express + Socket.io (420 lines)
│   ├── package.json         ← Dependencies
│   └── vakilconnect.db      ← SQLite database (auto-created)
│
└── backend/                 ← Production backend (PostgreSQL)
    ├── server.js            ← Production-grade
    ├── config/              ← DB, Razorpay config
    ├── routes/              ← 6 route files
    ├── middleware/          ← JWT auth
    ├── socket/              ← Real-time handlers
    ├── database/schema.sql  ← 11 tables + triggers + indexes
    └── README.md            ← Production deployment guide
```

---

## 🔍 Agar Kuch Problem Aaye

### "Node.js is not installed" error:
- https://nodejs.org/ se LTS download karo, install karo, START.bat phir chalao.

### Port 4000 already in use:
- `local-dev/server.js` kholo, `const PORT = 4000` ko `5000` ya koi aur number karo.

### Database reset karni hai:
- `local-dev/vakilconnect.db` delete karo, server restart karo — fresh data ayega.

### npm install stuck:
- Cancel karo (Ctrl+C), `cd local-dev`, `npm cache clean --force`, phir `npm install` karo.

---

## 🌐 Production Deploy Karne Ke Liye

`backend/` folder use karo (PostgreSQL + real Razorpay). `backend/README.md` mein complete guide hai:
- Railway / Render par deploy
- Supabase / Neon database
- Razorpay live keys
- Environment variables
- CORS, rate limiting, monitoring

---

**Koi question ho toh batao — aur features add kar dunga!**

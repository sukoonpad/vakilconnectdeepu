# VakilConnect — GitHub Push & Live Deployment Guide

This project is ready to push to GitHub and deploy live on Render.com (free tier). Follow the steps below in order.

---

## Prerequisites

- **Git for Windows** — https://git-scm.com/download/win (install with all default options, then restart)
- **GitHub account** — https://github.com/signup (free)
- **Render.com account** — https://render.com (free, sign up with GitHub)

---

## Part 1 — Push to GitHub (5 minutes)

### Option A — One-click (recommended)

Double-click **PUSH_TO_GITHUB.bat**. It will:

1. Check that Git is installed
2. Initialize the git repo
3. Create the first commit
4. Ask you for your GitHub repo URL
5. Push everything up

Before running it, create an empty repo on GitHub:

1. Go to https://github.com/new
2. Repository name: **vakilconnect**
3. Visibility: **Public** (as you chose)
4. **Do NOT** tick "Add a README file" — we already have one
5. Click **Create repository**
6. Copy the URL shown on the next page (looks like `https://github.com/YOUR_USERNAME/vakilconnect.git`)
7. Go back, run `PUSH_TO_GITHUB.bat`, paste the URL when asked

### Option B — Manual commands

Open Command Prompt in this folder and run:

```bat
rmdir /s /q .git
git init -b main
git config user.email "sukoonpad@gmail.com"
git config user.name "Deepu"
git add .
git commit -m "Initial commit: VakilConnect legal marketplace"
git remote add origin https://github.com/YOUR_USERNAME/vakilconnect.git
git push -u origin main
```

When GitHub asks for credentials, use your GitHub username + a **Personal Access Token** (Settings → Developer settings → Personal access tokens → generate new token with `repo` scope). Or use GitHub Desktop which handles auth automatically.

---

## Part 2 — Deploy Live on Render.com (5 minutes)

Once the code is on GitHub, make it run live:

1. Go to https://render.com and sign up with GitHub.
2. Click **New + → Blueprint**.
3. Select your **vakilconnect** repository.
4. Render reads `render.yaml` and shows you the service it will create.
5. Click **Apply**. Deployment starts automatically (~2-3 minutes).
6. You'll get a live URL like `https://vakilconnect.onrender.com`.

### What to expect on the free tier

- Service **sleeps after 15 min** of inactivity. First request after sleep takes ~30 seconds to wake up.
- Database **resets on each deploy** (SQLite is not persisted on free tier). Fine for demo, not for real user data.
- 750 free hours per month.
- HTTPS / SSL is included automatically.

### To keep it always-on

Upgrade to Render's **Starter plan** ($7/month) — no sleep, plus add a persistent disk for the SQLite DB. Or migrate to PostgreSQL (also available on Render) once you have real users.

---

## Part 3 — After the site is live

Once your Render URL works, test these in your browser:

1. `https://your-url.onrender.com/app` — should show the VakilConnect UI
2. `https://your-url.onrender.com/api/health` — should return `{"status":"healthy",...}`
3. OTP login still uses the hardcoded `123456` — this is dev mode

**Before sharing with real users**, complete the "Before Production" checklist in [README.md](README.md): real SMS OTP, real payment gateway, Postgres migration, legal review (Bar Council Rule 36), Privacy Policy, and Terms of Service.

---

## Troubleshooting

**`git push` fails with "authentication failed"**
→ Use a Personal Access Token instead of your password. Settings → Developer settings → Personal access tokens → Generate new token → `repo` scope.

**Render deploy fails with "node: experimental-sqlite"**
→ Check that `NODE_VERSION` in `render.yaml` is `22.12.0` or higher. Free tier sometimes defaults to older Node.

**`START.bat` works locally but Render deploy shows 502**
→ Make sure your server is listening on `process.env.PORT`, not a hardcoded 4000. `server-nodeps.js` already handles this correctly.

**Pushed to GitHub but can't see my files**
→ Check `.gitignore` — `node_modules/`, `*.db`, `*.env` are excluded on purpose. These should not be in git.

---

## Contact

Deepu · sukoonpad@gmail.com

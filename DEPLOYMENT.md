# UPVANTA Production Deployment Guide

This guide documents how to configure, verify, and deploy the **UPVANTA** full-stack application (`backend/` + `frontend/`) safely in production.

---

## 1. MongoDB Atlas Setup

In production (`NODE_ENV=production`), [`backend/config/db.js`](backend/config/db.js) strictly enforces a live MongoDB connection and disables the development `mock-db-store.json` fallback. Startup will abort if `MONGODB_URI` is missing, contains placeholders, or fails to connect.

1. Create a MongoDB Atlas cluster (or managed MongoDB 6+ instance).
2. Create a database user with least-privilege `readWrite` permissions on the `upvanta` / `vylo` database.
3. Configure Network Access IP allowlists for your backend hosting egress IPs (avoid leaving `0.0.0.0/0` open permanently unless required by dynamic serverless IPs).
4. Set `MONGODB_URI` in the backend host environment using your `mongodb+srv://...` connection string with `retryWrites=true&w=majority`.

---

## 2. Backend Deployment

- **Working Directory:** `backend/`
- **Install Command:** `npm ci --omit=dev` (installs production dependencies only; add `cloudinary` if using direct Cloudinary SDK uploads)
- **Start Command:** `npm start` (`node server.js`)
- **Required Runtime Flag:** `NODE_ENV=production`
- **Reverse Proxy Trust:** Set `TRUST_PROXY=true` (or proxy hop count such as `1`) when deployed behind Render, Railway, AWS ALB, Cloudflare, or Nginx so Express `req.ip` and rate limiters inspect the client IP rather than the proxy IP. Keep `TRUST_PROXY=false` if directly exposed.
- **Seed Safety:** Test user auto-seeding (`alex@vylo.com`, `mohamednowfel582@vylo.com`) and dev endpoints (`/api/auth/dev-reset-password`, `/api/auth/dev-inbox`) are automatically disabled when `NODE_ENV=production`.

---

## 3. Frontend Deployment

The React + Vite SPA supports **two** production topologies:

### Option A: Single-Service Monolithic Hosting (Recommended for Simpler Setup)
1. Build the frontend bundle:
   ```bash
   cd frontend
   npm ci
   npm run build
   ```
2. Leave `VITE_API_BASE_URL` unset (or empty) during `npm run build` so requests target same-origin `/api` and `/uploads`.
3. Deploy the repository to Node hosting where `backend/server.js` runs (`server.js` automatically serves `../frontend/dist` and falls back non-`/api` routes to `index.html`).

### Option B: Split Static CDN + Backend API (e.g., Vercel / Netlify + Render / Railway)
1. Configure `VITE_API_BASE_URL` in the frontend build environment (see [frontend/.env.example](frontend/.env.example)) to your HTTPS backend origin (e.g., `https://api.yourdomain.com`, without trailing `/api`).
2. Run `npm run build` and serve `frontend/dist/`.
3. Configure SPA fallback rewrites on your CDN (`/* -> /index.html` with HTTP 200) so client-side routes (`/public-space`, `/resumes`, `/security`, etc.) reload cleanly.
4. Configure `CORS_ORIGIN` on the backend to match your deployed frontend origin(s).

---

## 4. Environment Variables Reference

Configure these directly in your hosting provider's secret manager (never commit `.env` files to Git).

### Backend (`backend/.env.example`)
| Variable | Purpose | Production Requirement |
|---|---|---|
| `PORT` | HTTP server listening port (default `5000`) | Provided by host or configured |
| `NODE_ENV` | Runtime mode (`production` enforces strict checks) | **Required (`production`)** |
| `MONGODB_URI` | MongoDB Atlas connection string | **Required** |
| `JWT_SECRET` | Cryptographic secret signing session JWTs (`>= 16` chars) | **Required** |
| `JWT_EXPIRES_IN` | Token & session expiry window (default `7d`) | Recommended (`7d`) |
| `TRUST_PROXY` | Reverse proxy `X-Forwarded-For` trust (`true`, hop count, or `false`) | Set `true`/`1` behind proxy |
| `CORS_ORIGIN` | Comma-separated allowed browser origins | **Required for split hosting** |
| `FRONTEND_URL` | Fallback primary frontend origin if `CORS_ORIGIN` unset | Recommended |
| `APP_TIMEZONE` | Application reference timezone (`Asia/Kolkata`) | Recommended (`Asia/Kolkata`) |
| `OTP_EXPIRY_MINUTES` | OTP expiration duration in minutes (default `10`) | Default `10` |
| `OTP_RESEND_COOLDOWN_SECONDS` | Minimum wait before OTP resend (default `60`) | Default `60` |
| `MAX_OTP_ATTEMPTS` | Maximum wrong OTP attempts before lockout (default `3`) | Default `3` |
| `POST_EDIT_WINDOW_MINUTES` | Public Space post edit deadline (default `15`) | Default `15` |
| `POST_DELETE_WINDOW_MINUTES` | Optional post delete deadline (`0` = unlimited) | Default `0` |
| `RAZORPAY_KEY_ID` | Razorpay key ID (`rzp_test_...` for Test Mode, `rzp_live_...` for Live) | Required if enabling payments |
| `RAZORPAY_KEY_SECRET` | Razorpay secret used for HMAC-SHA256 verification | **Required** |
| `EMAIL_WEBHOOK_URL` | Outbound webhook for OTP, temp-password, and invoice emails | **Required for real email delivery** |
| `SMS_WEBHOOK_URL` | Outbound webhook for mobile OTP / recovery SMS delivery | Optional / Required for SMS |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary workspace cloud name | Recommended for durable media |
| `CLOUDINARY_API_KEY` | Cloudinary API key | Recommended for durable media |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret | Recommended for durable media |

### Frontend (`frontend/.env.example`)
| Variable | Purpose | Requirement |
|---|---|---|
| `VITE_API_BASE_URL` | Backend base origin (e.g. `https://api.example.com`) when split-hosted; leave blank for same-origin | Optional / Required for split deploy |

---

## 5. CORS and Frontend-Backend Connection

- [`backend/server.js`](backend/server.js) enforces an origin allowlist via `CORS_ORIGIN` / `FRONTEND_URL` when `NODE_ENV=production`.
- Set `CORS_ORIGIN` to the exact scheme + domain of your frontend (e.g. `https://upvanta.example.com`), avoiding trailing slashes or `*`.
- Requests without an `Origin` header (same-origin assets, server health checks, CLI checks) continue to operate cleanly.

---

## 6. Razorpay Configuration

- `backend/services/razorpayService.js` throws at boot if `RAZORPAY_KEY_SECRET` is missing in `NODE_ENV=production`.
- `isTestMode()` is **automatically disabled** whenever `NODE_ENV === 'production'`, hiding synthetic `testPayment` bypass helpers on both Subscription (`/api/subscriptions/payments/*`) and Resume (`/api/resumes/:id/payment/*`) workflows.
- Subscription checkout enforces the server-side `05:00 AM - 11:45 AM IST` (`Asia/Kolkata`) payment window and verifies HMAC-SHA256 payment signatures server-side before plan activation or invoice dispatch.
- For initial staging verification, deploy with `rzp_test_...` credentials or test keys in an explicit staging environment before switching to `rzp_live_...`.

---

## 7. Email & SMS Configuration

- In production (`NODE_ENV=production`), plaintext OTPs and temporary passwords are **never** logged to stdout or stored in `testDeliveryInbox`.
- Configure `EMAIL_WEBHOOK_URL` to point to an authenticated transactional mail relay (SendGrid / Postmark / Resend / Nodemailer worker) expecting JSON payloads containing `{ event, channel, destination, ... }`.
- Configure `SMS_WEBHOOK_URL` similarly for Twilio / AWS SNS mobile OTP delivery on password recovery (`resetMethod: 'MOBILE'`).

---

## 8. Cloudinary Media Storage

- Public Space image/video uploads (`POST /api/public-space/media/upload`) enforce MIME/size limits (`10 MB` images, `100 MB` videos) and support Cloudinary CDN storage.
- If deploying to ephemeral container filesystems (Render, Railway, Fly, Heroku), local `backend/uploads/` files will not survive container restarts. To activate persistent CDN uploads:
  1. Install the SDK in `backend/`: `npm install cloudinary`
  2. Configure `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`.
- Verify `isSimulated` is false and returned URLs begin with `https://res.cloudinary.com/...`.

---

## 9. Health-Check Verification

Probe the health endpoint immediately after startup:

```bash
curl -sS https://your-backend-domain/api/health
```

Expected JSON shape (`200 OK`):

```json
{
  "status": "ok",
  "service": "UPVANTA Backend API",
  "environment": "production",
  "database": "mongodb"
}
```

Confirm `"database": "mongodb"` — in production, startup will exit before serving if MongoDB is disconnected.

---

## 10. Post-Deployment Smoke Tests

Run the following non-destructive checks after deployment:
1. **Static SPA & Security Headers:** Load `/` and `/internships`; refresh `/public-space` directly to confirm SPA rewrite works; verify `X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY` headers on responses.
2. **Dev Endpoints Blocked:** Confirm `GET /api/auth/dev-inbox` returns `404` and `POST /api/auth/dev-reset-password` is disabled (`404`/`403`) in production.
3. **Registration & Chrome OTP Flow:** Register a test account in an incognito/Chrome browser, log out, sign back in on `/login`, and verify Chrome Email OTP triggers via `EMAIL_WEBHOOK_URL` and unlocks `/profile` and `/security`.
4. **Multi-Language Preference Persistence:** Switch UI language (`English -> Español`) and reload to confirm user profile persistence; verify selecting `Français` triggers the Email OTP modal.
5. **Quota & IST Windows:** Verify `/subscriptions` reflects current `Asia/Kolkata` payment window status accurately and opportunity application decrements quota cleanly.
6. **Resume Editor & Preview:** Create a draft resume in `/resumes/new`, customize template/font/accent color, and confirm MongoDB persistence across browser reload.

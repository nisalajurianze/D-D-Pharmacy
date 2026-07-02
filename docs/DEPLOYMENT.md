# Deployment Guide

## Frontend On Vercel

Create two Vercel projects:

- Store root directory: `apps/store`
- Admin root directory: `apps/admin`

Set:

```bash
VITE_API_BASE_URL=https://your-railway-api.example.com/api
VITE_GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
VITE_SITE_URL=https://your-store.vercel.app
VITE_TURNSTILE_SITE_KEY=your-cloudflare-turnstile-site-key
```

Build command:

```bash
npm run build
```

Output directory:

```bash
dist
```

## Backend On Railway

Deploy the `api` directory as a Docker service. `railway.json` already points Railway at the `api` folder and uses the Dockerfile builder. Required variables are listed in `api/.env.example`, `.env.docker.example`, and the root `.env.example`. Real `.env`, `api/.env`, and `.env.docker` files are ignored and must stay out of Git.

Health check:

```text
/api/health
```

The API Dockerfile uses a production Node image, installs production dependencies plus the pinned MongoDB Database Tools used by encrypted backups, exposes port `5000`, and starts `src/server.js`.

### Required Secrets Checklist

| Variable | Notes |
|---|---|
| `JWT_SECRET` | 64+ chars, cryptographically random |
| `JWT_REFRESH_SECRET` | Separate 64+ char random value; never reuse `JWT_SECRET` |
| `COOKIE_SECRET` | 64+ chars, cryptographically random |
| `API_PUBLIC_URL` | Public HTTPS Railway API origin, without `/api` |
| `INVOICE_VERIFY_BASE_URL` | Public HTTPS invoice verification endpoint ending in `/api/invoices/verify` |
| `MONGODB_URI` | Production replica-set or Atlas URI; inventory workflows use MongoDB transactions |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | From Cloudinary dashboard |
| `RESEND_API_KEY` | From Resend dashboard |
| `EMAIL_FROM` | Verified sender domain (e.g. `noreply@yourdomain.com`) |
| `STORE_CLIENT_URL` / `ADMIN_CLIENT_URL` | Exact production frontend URLs for CORS |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Required when browser push notifications are enabled |

Optional provider adapters stay disabled and fail closed until their full variable group is configured:

| Variable Group | Notes |
|---|---|
| `COURIER_PROVIDER=generic`, `COURIER_API_URL`, `COURIER_API_KEY` | Enables Admin dispatch and live-tracking refresh against the selected courier REST adapter |
| `BACKUP_PROVIDER=presigned-http`, `BACKUP_PRESIGN_URL`, `BACKUP_API_KEY`, `BACKUP_ENCRYPTION_KEY` | Enables scheduled/manual AES-256-GCM encrypted `mongodump` uploads and guarded restores. Use a 64-character hexadecimal encryption key. |
| `BACKUP_RETENTION_DAYS`, `BACKUP_MAX_ARCHIVE_MB` | Controls object cleanup and the maximum buffered encrypted archive size |
| `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, `FCM_PRIVATE_KEY` | Enables Android native push delivery through Firebase Cloud Messaging HTTP v1 |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Enables the API-hosted Expo WebView challenge and backend token verification |

The backup presign broker must accept `{ operation, objectKey, contentType }` for `put`, `get`, and `delete`, then return a short-lived HTTPS `{ url, headers? }` for the chosen S3/B2-compatible bucket. Configure the bucket lifecycle policy as a second retention guard.

The Expo Android app registers a device token only after explicit customer opt-in. Provide Firebase `google-services.json` through secure EAS build configuration. Never commit that file or the FCM service-account private key. Web notifications continue to use the separate VAPID adapter.

Web Turnstile forms require `VITE_TURNSTILE_SITE_KEY` in both Vercel frontend projects. Native Turnstile runs in an Expo WebView backed by `/api/mobile/turnstile`, following Cloudflare's mobile integration pattern. The same Cloudflare widget can be reused if its allowed hostnames include the Store domain, Admin domain, and Railway API hostname.

**Do not** use demo seeds or insecure secrets in production. Rotate `JWT_SECRET`, `COOKIE_SECRET`, and refresh-token related secrets together if compromise is suspected; this invalidates active sessions.

### Railway Steps

1. Create a Railway service from the repository and select the `api` service defined in `railway.json`.
2. Set `NODE_ENV=production`, `PORT=5000`, `API_PUBLIC_URL`, `INVOICE_VERIFY_BASE_URL`, and every required secret from the checklist.
3. Attach an Atlas or replica-set MongoDB connection string through `MONGODB_URI`. Standalone MongoDB servers are not supported in production because inventory workflows use transactions.
4. Run `npm run indexes:create` as a Railway one-off command after the first deploy and after schema index changes. The command creates missing unique, search, query, and TTL indexes without dropping existing indexes.
5. Deploy and confirm Railway's health check reaches `/api/health`.
6. Open the Railway deployment URL and verify `/api/health` returns `status: ok`.

### Vercel Steps

1. Create one Vercel project for `apps/store` and one for `apps/admin`.
2. Set `VITE_API_BASE_URL` to the Railway API URL with the `/api` suffix.
3. Set `VITE_SITE_URL` on the store app so canonical URLs, `robots.txt`, and `sitemap.xml` use the production store domain.
4. Set `VITE_GOOGLE_CLIENT_ID` only when Google sign-in is configured.
5. Set `VITE_TURNSTILE_SITE_KEY` on Store and Admin when Cloudflare Turnstile is enabled.
6. Keep frontend projects free of backend secrets. Cloudinary, Resend, JWT, cookie, Turnstile secret key, and MongoDB secrets belong only on Railway.
7. Deploy store first, deploy admin second, then update Railway `STORE_CLIENT_URL` and `ADMIN_CLIENT_URL` to the final Vercel URLs.

## Google Sign-In

Create a Google OAuth web client and add these authorized JavaScript origins:

```text
https://your-store.vercel.app
https://your-admin.vercel.app
```

Add the client ID to both Vercel frontend projects as `VITE_GOOGLE_CLIENT_ID` and to Railway as `GOOGLE_CLIENT_ID`.

Set `GOOGLE_CLIENT_SECRET` to the OAuth client secret from Google Cloud Console.

## Pre-Deployment Checklist

1. Replace `api/.env` and `.env.docker` with real local secrets -- never commit the template values.
2. Set `NODE_ENV=production` on Railway.
3. Ensure `STORE_CLIENT_URL` and `ADMIN_CLIENT_URL` match production URLs exactly (CORS + cookie secure flag).
4. Run `npm run build` locally to confirm both frontends compile without errors before deploying.
5. Seed data is for development only (`npm run seed`); production uses its own MongoDB instance.
6. Verify `trust proxy` is active (automatic when deployed behind Vercel/Railway proxies).
7. Regularly review audit logs via `/api/admin/audit-logs`.
8. Run the checks in `docs/TEST_PLAN.md` before promoting a deployment.
9. Run a staging checkout, cancellation, completed-order, and purchase-order receive rehearsal against the production-style replica set before launch.
10. Run `npm run indexes:create` against staging and production after schema index changes.
11. When courier credentials are enabled, create a staging delivery order and rehearse Admin dispatch plus customer tracking-link visibility.
12. When backup credentials are enabled, trigger an encrypted staging backup, confirm retention cleanup, and rehearse restore against a disposable staging database before enabling the daily `02:00` cron.
13. When FCM credentials are enabled, install the Android EAS build on a physical device, opt in to notifications, and confirm an order-status update reaches the device.
14. When Turnstile is enabled, confirm Store, Admin, and Expo WebView challenges all load with the production hostname allowlist.

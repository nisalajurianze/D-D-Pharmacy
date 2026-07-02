# Premium Pharmacy Web Platform

A mobile-first, premium full-stack pharmacy platform with a separate customer store app, separate admin dashboard app, and a shared secure Node.js/Express API backed by MongoDB.

## Apps

- `apps/store` - React customer storefront with product browsing, prescription upload, cart, checkout, profile, notifications, chat/support, CMS pages, light/dark mode, and PWA support.
- `apps/admin` - React admin dashboard with orders, prescriptions, products, categories, inventory, users, RBAC, analytics, payments, CMS, notifications, coupons, suppliers, settings, exports, and audit logs.
- `api` - Express API with MongoDB models, JWT auth, RBAC, Cloudinary uploads, Resend email wiring, payment settings, analytics aggregations, exports, Docker support, and Railway-ready health checks.

## Local Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy API environment variables:

   ```bash
   cp api/.env.example api/.env
   ```

3. For Docker Compose, copy the Docker-specific example and fill real local secrets outside Git:

   ```bash
   cp .env.docker.example .env.docker
   ```

4. Start services:

   ```bash
   npm run dev:api
   npm run dev:store
   npm run dev:admin
   ```

## Environment Variables

Backend variables live in `api/.env.example`. Docker Compose variables live in `.env.docker.example`; copy it to ignored `.env.docker` for local container runs. Frontend apps use:

- `VITE_API_BASE_URL`
- `VITE_GOOGLE_CLIENT_ID` when Google sign-in is enabled
- `VITE_SITE_URL` for canonical URLs, `robots.txt`, and `sitemap.xml` generation

No backend secrets should ever be exposed to frontend apps.

### Critical Secrets

| Variable | Requirement |
|---|---|
| `JWT_SECRET` | Minimum **64 characters** -- use a cryptographically random string |
| `COOKIE_SECRET` | Minimum 64 characters |
| `JWT_REFRESH_SECRET` | Separate random 64+ character value in production |
| `API_PUBLIC_URL` | Public Railway API origin in production, used for private media proxy links |
| `INVOICE_VERIFY_BASE_URL` | Public invoice verification endpoint in production |
| `MONGODB_URI` | Atlas or replica-set URI in production; inventory workflows use transactions |
| `REDIS_URL` | **Required for production caching** — shared cache across Railway replicas (e.g., `redis://...` or `rediss://...`) |

The API also accepts selected legacy names from older projects:

- `MONGO_URI` as an alias for `MONGODB_URI`
- `JWT_ACCESS_SECRET` as an alias for `JWT_SECRET`
- `JWT_ACCESS_EXPIRES` as an alias for `JWT_EXPIRES_IN`
- `EMAIL_FROM_NAME` + `SMTP_USER` can build `EMAIL_FROM` when `EMAIL_FROM` is not set

## Build Commands

```bash
npm run build
npm run build --workspace @pharmacy/store
npm run build --workspace @pharmacy/admin
npm run build --workspace @pharmacy/api
```

The store app runs `apps/store/scripts/generate-sitemap.mjs` before build so `public/robots.txt` and `public/sitemap.xml` stay aligned with `VITE_SITE_URL`.

## Deployment

- Customer store: Vercel project rooted at `apps/store`.
- Admin dashboard: Vercel project rooted at `apps/admin`.
- Backend API: Railway Docker deployment rooted at `api`.

## Demo Accounts

The seed script creates:

- Super admin: `admin@pharmacy.test` / `Admin@12345`
- Staff pharmacist: `pharmacist@pharmacy.test` / `Staff@12345`
- Customer: `customer@pharmacy.test` / `Customer@12345`

Change all demo passwords before real deployment.

## Security Notes

- Passwords are hashed with bcrypt (cost factor 12) before storage.
- Admin and sensitive APIs enforce JWT authentication and fine-grained RBAC permissions.
- Upload endpoints validate file type and size before Cloudinary upload. File extensions are cross-validated against MIME types.
- Generated local VAPID keys are cached outside source under `.cache/`; production should provide `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` through Railway variables.
- API uses Helmet with HSTS (production), Content-Security-Policy, CORS allow-listing, rate limits, MongoDB query sanitization, request size limits, and centralized error handling.
- Stack traces and internal error details are hidden in production.
- JWT tokens are automatically invalidated when a user changes their password (`passwordChangedAt` check).
- Prescription, chat, and medical-question workflows always route to pharmacist/admin review. The system does not provide automatic diagnosis, dosage advice, or symptom-based medicine recommendations.
- Card/debit details are not stored. Gateway flow is represented as hosted-checkout metadata only.
- Audit logs capture all admin mutations including user status changes, order actions, export actions, and settings updates.
- Production replica-set deployments wrap checkout reservation, cancellation restock, order status rewards, and purchase-order receiving in MongoDB transactions.

## Performance Notes

- Store/admin UIs use plain CSS tokens, lightweight React, lazy routes, CSS scroll snap rails, skeleton states, debounced search/filter controls (260-280ms), and no heavy carousel/parallax libraries.
- Backend list APIs are paginated and models include search/filter indexes.
- Analytics use MongoDB aggregation pipelines and exclude cancelled orders from revenue.
- Images are modeled for Cloudinary responsive delivery (`f_auto,q_auto`) and fixed aspect ratios to avoid layout shift.
- Product cards and details request responsive Cloudinary image sizes, use async decoding, and expose recently viewed items without extra API calls.
- Rate limiters are applied per-endpoint: public (250/15min), auth (25/15min), orders (20/5min), prescriptions (5/30min), chat messages (30/5min), uploads (authenticated).
- **Home page, dashboard, and analytics responses are cached** (60s–120s TTL). Set `REDIS_URL` in production for shared caching across Railway replicas.
- **Response compression** is enabled via the `compression` middleware for all JSON and text responses.

## Mobile QA Checklist

- Navbar search drops inline with smooth panel transition on mobile.
- Product cards keep stable image ratios and tap-friendly 44px minimum button heights.
- Cart, checkout, prescription upload, chat, search, profile, and admin resources remain readable below 390px width.
- Admin tables collapse into bordered card rows on mobile (table headers converted to `data-label` pseudo-elements).
- Theme switch persists in `localStorage` and keeps contrast in both light/dark modes.
- Search and filters debounce API calls at 260-280ms.
- Upload forms show safety/privacy notes and reject unsupported files.
- All animations respect `prefers-reduced-motion` and fall to instant transitions.

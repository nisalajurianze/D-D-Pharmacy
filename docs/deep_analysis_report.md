# 🔍 Deep Analysis Report — Premium Pharmacy Platform

> [!WARNING]
> **DEPRECATED:** This document is outdated. Please refer to [FULL_PROJECT_DEEP_AUDIT_2026-07-16.md](file:///D:/Projects/D&D%20Pharmacy/docs/FULL_PROJECT_DEEP_AUDIT_2026-07-16.md) for the active, comprehensive source of truth regarding the platform audit and security hardening roadmap.

> Full codebase analysis across **API (backend)**, **Store (customer frontend)**, and **Admin (dashboard frontend)**.

---

## Summary

The project architecture is solid — monorepo with workspaces, clean separation of concerns, 27 MongoDB models, 8 route files, 12 controllers, proper middleware stack. However, I found **32 issues** ranging from critical bugs and security holes to performance problems and missing logic.

---

## 🔴 CRITICAL BUGS (will crash or cause wrong behavior)

### 1. `searchSuggestions` fetches ALL products for `didYouMean` — performance bomb
**File:** [productController.js](file:///d:/Project%20phamacy/api/src/controllers/productController.js#L80-L89)  
The search suggestions endpoint loads up to 50 products with `.limit(50).select("name")` just to run Levenshtein distance on their names. With thousands of products, this is slow. But worse — it **always runs**, even when products already matched. The query also lacks the `isVisible: true` filter awareness for candidates.

### 2. `trust proxy` set to `true` in ALL non-test environments  
**File:** [app.js](file:///d:/Project%20phamacy/api/src/app.js#L18)  
`app.set("trust proxy", env.NODE_ENV !== "test")` means in development mode it trusts X-Forwarded-For headers. This should be `1` or `"loopback"` in dev, and only `true` in production behind a known reverse proxy (Railway/Vercel).

### 3. `passwordChangedAt` always set on registration — immediately invalidates first token
**File:** [User.js](file:///d:/Project%20phamacy/api/src/models/User.js#L70-L74)  
The `pre("save")` hook sets `passwordChangedAt = new Date()` every time password is modified. On registration, this timestamps the password change. Then in [auth.js:L26-L30](file:///d:/Project%20phamacy/api/src/middleware/auth.js#L26-L30), the token issued during registration can be rejected because `passwordChangedAt > issuedAt` when both happen in the same millisecond. Race condition on first login.

### 4. `resetPasswordSchema` requires token to be exactly 64 chars — but token is 32 random bytes hex-encoded = 64 chars
**File:** [authController.js](file:///d:/Project%20phamacy/api/src/controllers/authController.js#L211)  
`z.string().min(64).max(64)` — this works for `crypto.randomBytes(32).toString("hex")` which produces 64 hex chars. However, the user receives a URL with this token in the query string. URL encoding could modify the value. This is fragile — should use `.length(64)` or simply `.min(1)`.

### 5. `api()` client sets `Content-Type: application/json` on ALL requests — breaks file uploads
**File:** [store api.js](file:///d:/Project%20phamacy/apps/store/src/lib/api.js#L6-L8)  
The `api()` function always sets `Content-Type: application/json`. When used for multipart uploads (FormData), this header breaks the request because the browser needs to set the correct multipart boundary. The `uploadFile()` function correctly avoids this, but any code accidentally using `api()` for uploads will fail.

### 6. Order number collision risk
**File:** [orderController.js](file:///d:/Project%20phamacy/api/src/controllers/orderController.js#L235)  
`orderNumber: "RX-" + Date.now().toString(36).toUpperCase()` — `Date.now()` has millisecond precision. Under concurrent requests, two orders created in the same millisecond will have the same order number, causing a MongoDB unique constraint violation crash.

### 7. Coupon `usedCount` never incremented after checkout
**File:** [orderController.js](file:///d:/Project%20phamacy/api/src/controllers/orderController.js#L206-L264)  
`buildOrderFromPayload` validates the coupon and applies the discount, but never calls `coupon.usedCount += 1; await coupon.save()`. Coupons with usage limits will never be enforced.

### 8. `complaintStatuses` missing `"Reopened"` — customer route allows it
**File:** [enums.js](file:///d:/Project%20phamacy/api/src/constants/enums.js#L50-L57) vs [customerRoutes.js](file:///d:/Project%20phamacy/apps/store/../../api/src/routes/customerRoutes.js#L86-L89)  
Customer route allows setting status to `"Reopened"`, but the enum doesn't include it. Mongoose validation will reject the update silently.

---

## 🟠 SECURITY ISSUES

### 9. Admin CRUD `create` accepts raw `req.body` — mass assignment vulnerability
**File:** [crudController.js](file:///d:/Project%20phamacy/api/src/controllers/crudController.js#L46-L48)  
`Model.create(req.body)` passes the entire request body to MongoDB. An attacker can set any field: `{ role: "Super Admin", status: "Active" }` on User creation via admin routes. Same for `update` with `findByIdAndUpdate(id, req.body)`.

### 10. Admin user CRUD exposes password hash  
When admin fetches users via the generic CRUD controller, the `password` field is `select: false` — so this is partially mitigated. But `internalNotes`, `refreshTokenHash`, etc. are exposed to any admin with `manage_users` permission through the generic list/getById.

### 11. `updatePrescription` uses `Object.assign(prescription, req.body)` — mass assignment
**File:** [prescriptionController.js](file:///d:/Project%20phamacy/api/src/controllers/prescriptionController.js#L60)  
Admin can overwrite any field including `customer`, `uploads`, etc. by sending arbitrary body keys.

### 12. Chat `getChatDetail` marks all non-customer messages as seen — regardless of who views
**File:** [chatController.js](file:///d:/Project%20phamacy/api/src/controllers/chatController.js#L45-L49)  
When an admin views a chat, ALL messages from non-Customer senders get `seenAt` set. This should only mark messages as seen for the current viewer's perspective.

### 13. `submitPaymentReceipt` accepts raw URL/publicId from client  
**File:** [orderController.js](file:///d:/Project%20phamacy/api/src/controllers/orderController.js#L147-L148)  
Client sends `{ url, publicId, fileType }` directly. An attacker could submit any URL as a "payment receipt". Should verify the upload exists in UploadAsset collection and belongs to the user.

### 14. No `sensitiveRateLimiter` on admin login route
**File:** [authRoutes.js](file:///d:/Project%20phamacy/api/src/routes/authRoutes.js#L10)  
The same login endpoint is used by both customers and admins. The `sensitiveRateLimiter` (25 requests/15min) is applied, but this is shared across all users behind the same IP on Railway, which could block legitimate users.

### 15. `auditAction` on GET routes creates unnecessary audit logs
**File:** [adminRoutes.js](file:///d:/Project%20phamacy/api/src/routes/adminRoutes.js#L51-L54)  
Settings GET routes have `auditAction("get_branch_settings", "Settings")` — this creates an audit log entry for every read. Audit logs should track mutations, not reads. This will fill up the audit log collection with noise.

---

## 🟡 PERFORMANCE ISSUES

### 16. Cache never evicts expired entries proactively — memory leak
**File:** [cache.js](file:///d:/Project%20phamacy/api/src/config/cache.js#L1-L31)  
The in-memory cache only evicts expired entries when they're accessed (`get()`). Entries that expire but are never read again stay in memory forever. Needs periodic cleanup.

### 17. `getHomeContent` makes 8 parallel DB queries on every request — no caching
**File:** [contentController.js](file:///d:/Project%20phamacy/api/src/controllers/contentController.js#L9-L43)  
The home page fires 8 simultaneous MongoDB queries. This should use the `cacheMiddleware` since home content changes rarely.

### 18. `dashboardOverview` makes 11 parallel DB queries — no caching
**File:** [analyticsController.js](file:///d:/Project%20phamacy/api/src/controllers/analyticsController.js#L9-L57)  
Dashboard overview fires 11 queries including aggregation pipeline. Should be cached for at least 30-60 seconds.

### 19. `didYouMean` runs Levenshtein against 50 products per search — O(n × m²)
**File:** [search.js](file:///d:/Project%20phamacy/api/src/utils/search.js#L24-L39)  
Full Levenshtein distance computation for every candidate. For each search request. With longer product names, this is computationally expensive.

### 20. Multiple text indexes on same collection may conflict
Several models have multiple text indexes, but **MongoDB only allows ONE text index per collection**. Models like `HealthTip` have a compound text index which is fine, but the search utility uses `$regex` instead of `$text`, so the text indexes are never actually used — wasted index overhead.

---

## 🔵 LOGIC & CORRECTNESS ISSUES

### 21. Store has no AuthContext — no user state management
**File:** [store main.jsx](file:///d:/Project%20phamacy/apps/store/src/main.jsx)  
The store app has `ThemeProvider` and `CartProvider` but **no AuthProvider**. Pages like Profile, Orders, Chat, etc. need authenticated user state. The store currently has no way to manage the logged-in user.

### 22. `CartContext` uses hardcoded `demoData` for related items
**File:** [CartContext.jsx](file:///d:/Project%20phamacy/apps/store/src/context/CartContext.jsx#L15-L21)  
Related items in cart are computed from `demoProducts` import — not from the API. This will show incorrect/stale data in production.

### 23. `clearCookie` in logout doesn't match cookie options
**File:** [authController.js](file:///d:/Project%20phamacy/api/src/controllers/authController.js#L155)  
`res.clearCookie("accessToken")` doesn't pass the same `domain`, `path`, `sameSite`, `secure` options used in `setTokenCookie`. Browsers require matching options to clear a cookie.

### 24. `ChatSupport.jsx` is an empty placeholder
**File:** [ChatSupport.jsx](file:///d:/Project%20phamacy/apps/store/src/pages/ChatSupport.jsx) — 110 bytes  
This page is likely just a redirect or stub. Chat support is a required feature.

### 25. `InventoryPage.jsx` and `PaymentSettings.jsx` are admin-only — no dedicated route in App.jsx
These pages exist but aren't mapped in the admin `App.jsx` routing. They may be handled by the generic `ResourcePage` fallback, but this means they lack specialized functionality.

### 26. Admin `App.jsx` doesn't use lazy loading — all pages are eagerly imported
**File:** [admin App.jsx](file:///d:/Project%20phamacy/apps/admin/src/App.jsx#L1-L25)  
All 22+ page components are imported eagerly at the top. The store app correctly uses `lazy()`, but the admin app loads everything upfront — larger bundle, slower initial load.

### 27. `payment.status` identical for both "Store Pickup" and other methods
**File:** [orderController.js](file:///d:/Project%20phamacy/api/src/controllers/orderController.js#L256)  
```js
status: payload.paymentMethod === "Store Pickup" ? "Pending Payment" : "Pending Payment"
```
This ternary always returns the same value — dead code / unfinished logic.

---

## 🟣 MISSING FEATURES & INCOMPLETE IMPLEMENTATIONS

### 28. No stock deduction on order creation
When an order is created, `stockQuantity` on products is never decremented and no `StockMovement` is logged. Customers can order items that are out of stock.

### 29. No `soldCount` update on order completion
Products have a `soldCount` field but nothing increments it when orders are completed.

### 30. No PWA service worker file
**File:** Store registers `/sw.js` but no `sw.js` file exists in `public/` directory.

### 31. No `manifest.json` or web app manifest for PWA
The store app registers a service worker but has no PWA manifest with icons, theme color, shortcuts, etc.

### 32. `Dockerfile` missing `HEALTHCHECK` instruction
**File:** [Dockerfile](file:///d:/Project%20phamacy/api/Dockerfile)  
Railway benefits from a HEALTHCHECK for container orchestration. The `/api/health` endpoint exists but isn't used in the Dockerfile.

---

## Priority Fix Order

| Priority | Issues | Impact |
|----------|--------|--------|
| 🔴 Fix Now | 1, 3, 5, 6, 7, 8 | Crashes, data corruption, wrong behavior |
| 🟠 Fix Soon | 9, 11, 13, 15, 23 | Security vulnerabilities |
| 🟡 Fix Next | 16, 17, 18, 21, 22, 26, 27, 28, 29 | Performance & correctness |
| 🔵 Backlog | 2, 4, 10, 12, 14, 19, 20, 24, 25, 30, 31, 32 | Polish & completeness |

---

> **I will now fix the critical and security issues across the codebase.**

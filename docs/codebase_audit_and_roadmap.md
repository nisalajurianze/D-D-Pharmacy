# 🏥 Premium Pharmacy Platform — Full Codebase Audit & Roadmap

> [!WARNING]
> **DEPRECATED:** This document is outdated. Please refer to [FULL_PROJECT_DEEP_AUDIT_2026-07-16.md](file:///D:/Projects/D&D%20Pharmacy/docs/FULL_PROJECT_DEEP_AUDIT_2026-07-16.md) for the active, comprehensive source of truth regarding the platform audit and security hardening roadmap.

> **Audited:** 2026-05-20 · **Scope:** 27 models, 12 controllers, 8 route files, 7 middleware, 5 services, 19 store pages, 22 admin pages, 3 CSS files (150 kB), infrastructure configs
> **Codebase Size:** ~85 files, ~7,500 lines backend / ~5,000 lines store / ~4,500 lines admin

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [🔴 Critical Security Issues (P0)](#-critical-security-issues-p0)
3. [🟠 Important Security Concerns (P1)](#-important-security-concerns-p1)
4. [🟡 Performance Bottlenecks (P2)](#-performance-bottlenecks-p2)
5. [🔵 Logic & Correctness Bugs (P3)](#-logic--correctness-bugs-p3)
6. [🟣 Code Quality & Architecture Issues](#-code-quality--architecture-issues)
7. [🎨 Design & UX Recommendations](#-design--ux-recommendations)
8. [🚀 New Feature Ideas](#-new-feature-ideas)
9. [📦 Infrastructure & DevOps](#-infrastructure--devops)
10. [📋 Full Roadmap Checklist](#-full-roadmap-checklist)

---

## Architecture Overview

```mermaid
graph TB
  subgraph Clients
    S["Store App<br/>(React + Vite)"]
    A["Admin App<br/>(React + Vite)"]
  end
  subgraph API["Express API"]
    MW["Middleware<br/>auth · cors · helmet · rate-limit · mongo-sanitize · multer"]
    CTRL["Controllers<br/>auth · order · product · chat · prescription · analytics · crud"]
    SVC["Services<br/>chatbot · email · notification · upload · invoice"]
  end
  subgraph Data
    DB["MongoDB Atlas<br/>27 Collections"]
    CLD["Cloudinary<br/>Image/PDF Storage"]
    RS["Resend<br/>Transactional Email"]
  end

  S --> MW --> CTRL --> SVC --> DB
  A --> MW
  SVC --> CLD
  SVC --> RS
```

| Layer | Files | Lines | Key Technologies |
|-------|-------|-------|------------------|
| **API** | 42 | ~7,500 | Express, Mongoose, JWT, Zod, bcrypt, QRCode |
| **Store** | 31 | ~5,000 | React 19, React Router, Lucide icons, Vite |
| **Admin** | 28 | ~4,500 | React 19, React Router, Lucide icons, Vite |
| **CSS** | 3 | ~4,200 | Vanilla CSS, glassmorphism, CSS variables |
| **Infra** | 6 | ~150 | Docker, Docker Compose, Railway, Vercel |

---

## 🔴 Critical Security Issues (P0)

> [!CAUTION]
> These must be fixed before any production deployment.

### SEC-01 · Stock Deduction Race Condition
**File:** [orderController.js](file:///d:/Project%20phamacy/api/src/controllers/orderController.js#L310-L335)

The `deductStockForOrder` function reads `product.stockQuantity`, subtracts, and saves in sequence. Under concurrent orders, two requests can both read `stockQuantity: 5`, deduct 3, and both write `2` — losing one deduction entirely.

```diff
- const previousStock = product.stockQuantity;
- const newStock = Math.max(previousStock - item.quantity, 0);
- product.stockQuantity = newStock;
- await product.save();
+ const updated = await Product.findByIdAndUpdate(
+   item.product,
+   { $inc: { stockQuantity: -item.quantity, soldCount: item.quantity } },
+   { new: true }
+ );
+ if (!updated) continue;
+ updated.stockStatus = getStockStatus(updated.stockQuantity, updated.lowStockThreshold);
+ await updated.save();
```

**Impact:** Customers can over-order past zero stock. Phantom inventory.

---

### SEC-02 · No Quantity Validation Against Actual Stock at Checkout
**File:** [orderController.js](file:///d:/Project%20phamacy/api/src/controllers/orderController.js#L230-L248)

`buildOrderFromPayload` verifies that products exist and are visible, but **never checks** if `product.stockQuantity >= item.quantity`. A customer can order 100 units of a product that only has 3 in stock.

**Fix:** Add stock validation:
```js
if (product.stockQuantity < item.quantity) {
  throw new ApiError(400, `Not enough stock for "${product.name}" (${product.stockQuantity} available)`);
}
```

---

### SEC-03 · JWT Access Token in Cookie Has 7-Day Expiry with No Refresh Token Rotation
**Files:** [authController.js](file:///d:/Project%20phamacy/api/src/controllers/authController.js#L36-L44), [auth.js](file:///d:/Project%20phamacy/api/src/middleware/auth.js)

The access token cookie has `maxAge: 7 * 24 * 60 * 60 * 1000` (7 days). There is no refresh token mechanism implemented despite the env schema defining `JWT_REFRESH_SECRET`. If a token is stolen, it remains valid for a full week.

**Recommendation:**
- Reduce access token cookie to 15–30 minutes
- Implement `/auth/refresh` endpoint using secure httpOnly refresh token cookie
- Store refresh token hash in User model (field already exists: `refreshTokenHash`)

---

### SEC-04 · `createPrescription` Uses Spread Operator on `req.body`
**File:** [prescriptionController.js](file:///d:/Project%20phamacy/api/src/controllers/prescriptionController.js#L20-L25)

```js
const prescription = await PrescriptionRequest.create({
  ...req.body, // ← mass assignment from unvalidated body
  customer: req.user?._id,
  ...
});
```

Despite Zod validation on the route, the controller spreads `req.body` instead of `req.validated.body`. A crafted request with extra fields (e.g., `status: "Completed"`, `assignedTo: "..."`) would bypass the validation schema.

**Fix:** Use `req.validated.body` or explicitly destructure only the allowed fields.

---

### SEC-05 · Chatbot Endpoint Has No Rate Limiting
**File:** [publicRoutes.js](file:///d:/Project%20phamacy/api/src/routes/publicRoutes.js#L60)

`POST /api/chatbot` is a public endpoint with no dedicated rate limiter. Only the global `publicRateLimiter` (250 req/15 min) applies. An attacker can spam the chatbot endpoint rapidly.

**Fix:** Add `messageRateLimiter` middleware (already defined in security.js but unused on this route).

---

## 🟠 Important Security Concerns (P1)

### SEC-06 · `autoIndex: true` in Non-Production Environments
**File:** [db.js](file:///d:/Project%20phamacy/api/src/config/db.js#L8)

`autoIndex` is disabled only in production. In staging/development, auto-indexing can cause unpredictable collection locks on large datasets.

---

### SEC-07 · Order Filter Allows Customer Parameter Spoofing
**File:** [orderController.js](file:///d:/Project%20phamacy/api/src/controllers/orderController.js#L40-L47)

The `listOrders` handler correctly scopes to `{ customer: req.user._id }` for Customer role, but then allows `req.query.customer` to override it on line 47: `if (req.query.customer) filters.customer = req.query.customer`. This only applies to Admin roles (since Customer filter is already set), but there's no `requireAdmin` check on this override path — verify this is intentional.

---

### SEC-08 · Email Service Swallows Errors Silently
**File:** [emailService.js](file:///d:/Project%20phamacy/api/src/services/emailService.js)

The `sendEmail` function does not handle errors. If Resend API fails, the promise rejection propagates up and could crash notification creation.

**Fix:** Wrap in try/catch and log failures without breaking the caller.

---

### SEC-09 · Google Login Creates User Without Password Validation Message
**File:** [authController.js](file:///d:/Project%20phamacy/api/src/controllers/authController.js#L112-L124)

When a new user registers via Google, a 32-byte random password is generated. However `passwordEnabled` is set to `false`, which is good. But there's no mechanism to prevent the user from later trying to "forgot password" and setting a real password on a Google-only account — which could create confusion.

---

### SEC-10 · CSV Export Has No Pagination — Can Dump 5,000 Records
**File:** [exportController.js](file:///d:/Project%20phamacy/api/src/controllers/exportController.js#L79)

The export endpoint fetches up to 5,000 records in a single query. For large datasets, this causes high memory usage and long response times.

**Fix:** Stream CSV output with a cursor instead of loading all records into memory.

---

## 🟡 Performance Bottlenecks (P2)

### PERF-01 · Home Page Makes 8 Parallel DB Queries — No Aggregation Pipeline
**File:** [contentController.js](file:///d:/Project%20phamacy/api/src/controllers/contentController.js#L9-L28)

The `/api/home` endpoint fires 8 separate queries (`ContentBlock`, `AdvertisingPost`, 3× `Product`, `Category`, `HealthTip`, `Faq`). While wrapped in `Promise.all`, this creates 8 concurrent MongoDB connections from the pool.

**Recommendation:** Combine product queries into a single aggregation pipeline using `$facet`:
```js
Product.aggregate([
  { $match: { isVisible: true } },
  { $facet: {
    bestSelling: [{ $match: { isBestSelling: true } }, { $limit: 12 }],
    featured: [{ $match: { isFeatured: true } }, { $limit: 12 }],
    offers: [{ $match: { isSpecialOffer: true } }, { $limit: 12 }]
  }}
])
```
This reduces 3 queries to 1.

---

### PERF-02 · Dashboard Overview Makes 11 Parallel DB Queries
**File:** [analyticsController.js](file:///d:/Project%20phamacy/api/src/controllers/analyticsController.js#L9-L57)

The `/api/admin/dashboard` endpoint fires 11 `Promise.all` queries. The 30-second cache helps, but consider combining count queries.

---

### PERF-03 · Shop Page Category Dropdown Uses Static Demo Data
**File:** [Shop.jsx](file:///d:/Project%20phamacy/apps/store/src/pages/Shop.jsx#L76)

The category filter dropdown maps over `demoCategories` (hardcoded demo data) instead of fetching live categories from `/api/categories`. Customers will see stale/incorrect categories.

**Fix:** Fetch categories from the API on mount and populate the dropdown dynamically.

---

### PERF-04 · Shop Page Has No Pagination — Loads All Products at Once
**File:** [Shop.jsx](file:///d:/Project%20phamacy/apps/store/src/pages/Shop.jsx#L28)

The Shop page fetches `data.docs` but never uses `data.page`, `data.totalPages`, or `data.total` for pagination. All matching products are displayed in a single grid.

**Fix:** Implement "Load More" or page-based navigation using the pagination response.

---

### PERF-05 · `didYouMean` Fetches 100 Products on Every Failed Search
**File:** [productController.js](file:///d:/Project%20phamacy/api/src/controllers/productController.js#L93)

When search returns 0 results, it pulls 100 product names and runs Levenshtein distance in JavaScript. This should be cached or pre-computed.

---

### PERF-06 · `deductStockForOrder` Runs Sequential N+1 Queries
**File:** [orderController.js](file:///d:/Project%20phamacy/api/src/controllers/orderController.js#L310-L335)

For each order item, it individually queries `Product.findById`, saves, then creates a `StockMovement`. An order with 8 items = 24 database operations.

**Fix:** Use `bulkWrite` for stock updates, then batch-insert stock movements.

---

### PERF-07 · Three Overlapping CSS Files (150 kB Combined)
**Files:** `styles.css` (71 kB), `premium.css` (47 kB), `pages.css` (32 kB)

Multiple selectors like `.bottom-tab-bar`, `.product-card`, and `.hero` are defined in 2–3 files with conflicting specificity. This causes unnecessary bytes and debugging complexity.

**Fix:** Consolidate into a single file or establish clear file boundaries (layout, components, pages).

---

## 🔵 Logic & Correctness Bugs (P3)

### BUG-01 · Profile Page Shows Static Demo Orders
**File:** [Profile.jsx](file:///d:/Project%20phamacy/apps/store/src/pages/Profile.jsx#L88-L102)

The "Recent Orders" section maps over `demoOrders` (imported from demo data) instead of fetching from `/api/orders?limit=5`. Customers see fake order numbers.

---

### BUG-02 · Consultation Form is Not Wired to Backend
**File:** [Profile.jsx](file:///d:/Project%20phamacy/apps/store/src/pages/Profile.jsx#L106-L118)

The "Request pharmacist consultation" form has `type="button"` and no submit handler. The form data is never sent anywhere.

---

### BUG-03 · Complaint Form is Not Wired to Backend
**File:** [Profile.jsx](file:///d:/Project%20phamacy/apps/store/src/pages/Profile.jsx#L120-L132)

Same issue — the "Submit Request" button for complaints/returns has no handler.

---

### BUG-04 · Mobile Menu Shows Login Link Even When Authenticated
**File:** [Navbar.jsx](file:///d:/Project%20phamacy/apps/store/src/components/Navbar.jsx#L151-L153)

The mobile drawer always shows both `<NavLink to="/profile">Profile</NavLink>` and `<NavLink to="/login">Login</NavLink>` regardless of auth state. Should conditionally show one or the other.

---

### BUG-05 · Cart Badge Missing from Mobile Bottom Tab When Not on Cart Page
**File:** [Navbar.jsx](file:///d:/Project%20phamacy/apps/store/src/components/Navbar.jsx#L187-L192)

The cart badge count only renders when `location.pathname === "/cart"`. It should **always** show if `count > 0`.

```diff
-  {location.pathname === "/cart" && (
-    <>
-      <span className="tab-indicator" />
-      {count > 0 && <span className="badge-count">{count}</span>}
-    </>
-  )}
+  {location.pathname === "/cart" && <span className="tab-indicator" />}
+  {count > 0 && <span className="badge-count">{count}</span>}
```

---

### BUG-06 · Coupon Discount Hardcoded on Frontend
**File:** [Checkout.jsx](file:///d:/Project%20phamacy/apps/store/src/pages/Checkout.jsx#L43)

The checkout calculates discount as: `coupon.toUpperCase() === "DEMO10" ? Math.round(subtotal * 0.1) : 0`. This is a hardcoded demo coupon. The backend has a full coupon system, but the frontend never calls it.

**Fix:** Add a "Validate Coupon" API call that returns the discount amount from the backend.

---

### BUG-07 · `updateUserStatus` Allows "Banned" and "Inactive" but User Model Only Has "Deactivated"
**File:** [settingsController.js](file:///d:/Project%20phamacy/api/src/controllers/settingsController.js#L60) vs [User.js](file:///d:/Project%20phamacy/api/src/models/User.js#L42)

The controller allows `["Active", "Suspended", "Banned", "Inactive"]` but the User model schema enum is `["Active", "Suspended", "Deactivated", "Pending Verification"]`. Setting status to "Banned" or "Inactive" will fail Mongoose validation silently.

---

### BUG-08 · `ChatSupport.jsx` is an Empty Redirect
**File:** [ChatSupport.jsx](file:///d:/Project%20phamacy/apps/store/src/pages/ChatSupport.jsx) — 110 bytes

This file is likely just a redirect or placeholder. The `/chat` route resolves to this component, which probably doesn't render a full chat interface. Users clicking "Chat Support" may see a blank page.

---

## 🟣 Code Quality & Architecture Issues

### ARCH-01 · No Global Error Boundary in React Apps
Both the Store and Admin apps lack a React Error Boundary. Any unhandled render error crashes the entire app with a white screen.

### ARCH-02 · `relatedItems` Never Used in CartContext
**File:** [CartContext.jsx](file:///d:/Project%20phamacy/apps/store/src/context/CartContext.jsx#L14)

The comment says "Related items should be fetched on the Cart page itself" but `relatedItems` is referenced in Checkout.jsx destructuring. Dead import.

### ARCH-03 · Duplicate `getStockStatus` Function
**Files:** [productController.js](file:///d:/Project%20phamacy/api/src/controllers/productController.js#L229-L233) and [orderController.js](file:///d:/Project%20phamacy/api/src/controllers/orderController.js#L337-L341)

Same function duplicated in two files. Extract to a shared utility.

### ARCH-04 · No TypeScript — Large Codebase Without Type Safety
With 85+ files and 17k+ lines, the project is entirely JavaScript. Adding TypeScript (even progressively) would prevent many of the bugs documented above.

### ARCH-05 · No Automated Tests Exist
No `__tests__`, `*.test.js`, or `*.spec.js` files anywhere. Zero test coverage.

### ARCH-06 · Authenticated Logout Doesn't Call the API
**File:** [AuthContext.jsx](file:///d:/Project%20phamacy/apps/store/src/context/AuthContext.jsx#L45-L48)

The `logout()` function only clears local state and localStorage. It never calls `POST /api/auth/logout` to clear the server-side httpOnly cookie.

---

## 🎨 Design & UX Recommendations

### UX-01 · Add Toast Notification System
Currently, success/error messages are inline text that's easy to miss. Implement a global toast/snackbar system that slides in from the bottom-right corner with auto-dismiss.

### UX-02 · Implement Skeleton Loading States Consistently
Only `Shop.jsx` uses `ProductSkeletons`. Other pages (Home, Profile, Product Details, Checkout) either show nothing or a single gray bar during loading. Add rich skeleton states for all pages.

### UX-03 · Add "Scroll to Top" on Route Change
When navigating between pages, the scroll position persists. Add a `ScrollToTop` component in `Shell.jsx` that scrolls to top on every location change.

### UX-04 · Mobile Bottom Tab: Add Gold Floating Center "Upload Rx" Button
Replace the 4-tab layout with a 5-tab layout with a raised center button for prescription upload — the platform's primary conversion action.

### UX-05 · Product Image Gallery with Swipe
Product Details page shows only a single image. Implement a swipeable image gallery using CSS scroll-snap for multi-image products.

### UX-06 · Add Pull-to-Refresh on Mobile
For the Shop and Home pages, add native-feeling pull-to-refresh gesture support using a lightweight CSS+JS approach.

### UX-07 · Dark Mode Toggle Animation
The theme toggle is instant. Add a smooth 300ms CSS transition on `background-color` and `color` changes for a premium feel.

### UX-08 · Order Tracking Visual Timeline
The `statusTimeline` array is available in order data but is never rendered visually. Create a vertical stepper/timeline component for order tracking.

### UX-09 · Empty States with Illustrations
Pages with no data (empty cart, no orders, no notifications) show plain text. Add illustrated empty states for a more polished look.

### UX-10 · Pulsing Stock Micro-badges
Add animated dot indicators next to stock status chips:
- 🟢 Green pulse = Available
- 🟡 Amber pulse = Low Stock
- 🔴 Static red = Out of Stock

---

## 🚀 New Feature Ideas

### FEAT-01 · Real-Time Notifications via SSE or WebSocket
Currently, notifications are only visible when the user actively navigates to the notifications page. Implement Server-Sent Events (SSE) for live notification delivery without page refresh.

### FEAT-02 · Wishlist / Save for Later
Allow customers to save products to a wishlist. Model already fits — just needs a `Wishlist` collection with `{ user, product }` and frontend support.

### FEAT-03 · Product Review System (Frontend Integration)
The `Review` model and admin management pages exist, but the Store app has no UI for customers to submit or view reviews on product pages.

### FEAT-04 · Address Management Page
The User model has a full `addresses` array schema, but there's no Store frontend page to add/edit/delete addresses. The Profile page has a placeholder card for "Address Book" that links to `/profile`.

### FEAT-05 · Delivery Area-Based Fee Calculation
The `DeliverySetting` model has an `areas` array with per-area fees, but the checkout never queries this. Implement area selection during checkout for accurate delivery fees.

### FEAT-06 · Coupon Validation Endpoint on Frontend
Create a "Apply Coupon" flow: customer enters code → frontend calls `/api/orders/validate-coupon` → shows discount preview before submitting order.

### FEAT-07 · Invoice PDF Generation & Download
The `buildVerifiedInvoice` service returns JSON + QR code data. Extend it to generate a downloadable PDF invoice using a library like `pdfkit` or `puppeteer`.

### FEAT-08 · Admin Dashboard Real-Time Revenue Charts
The `AnalyticsPage` exists but the Dashboard overview only shows static numbers. Add Chart.js or Recharts line/bar charts for revenue trends, order volume, and customer growth.

### FEAT-09 · Multi-Image Hero Slideshow (Admin-Managed)
The `ContentBlock` model supports `images` array, but the admin UI needs a proper multi-image upload interface to manage hero slides.

### FEAT-10 · Push Notification (PWA)
Service worker (`sw.js`) is already registered. Extend it with push notification support using the Web Push API for real-time order status alerts.

### FEAT-11 · Loyalty Points Integration at Checkout
The `LoyaltySetting` model and `user.loyaltyPoints` field exist, but there's no checkout integration. Allow customers to redeem points for discounts.

### FEAT-12 · Related Products Based on Purchase History
Currently, "Related Products" is category-based. Implement collaborative filtering: "Customers who bought X also bought Y".

---

## 📦 Infrastructure & DevOps

### INFRA-01 · Add Health Check to Docker Compose
The `docker-compose.yml` should include a `healthcheck` directive for the API service.

### INFRA-02 · Add `.env.example` File
There's no `.env.example` file documenting all required environment variables. New developers have to read `env.js` to understand setup.

### INFRA-03 · Add Pre-Commit Hooks
No linting or formatting enforcement. Add `husky` + `lint-staged` with ESLint and Prettier.

### INFRA-04 · Add CI/CD Pipeline
No GitHub Actions or CI configuration exists. Add automated build verification, lint checks, and (eventually) test runs on every push/PR.

### INFRA-05 · MongoDB Connection Fallback is a Security Risk
**File:** [db.js](file:///d:/Project%20phamacy/api/src/config/db.js#L31-L34)

If the cloud MongoDB connection fails, the server silently connects to `mongodb://127.0.0.1:27017/pharmacy`. In production (Railway), this fallback doesn't exist and wastes time. In development, it could connect to an unintended local database.

**Fix:** Only enable fallback when `NODE_ENV === "development"`.

---

## 📋 Full Roadmap Checklist

### 🔴 Phase 1: Critical Fixes (Before Production)
- [x] **SEC-01** Fix stock deduction race condition with atomic `$inc`
- [x] **SEC-02** Validate stock quantity at checkout
- [x] **SEC-03** Implement refresh token rotation (reduce access token to 15 min)
- [x] **SEC-04** Use `req.validated.body` in prescription controller
- [x] **SEC-05** Add rate limiter to `/api/chatbot` route
- [x] **BUG-05** Fix cart badge in mobile bottom tab bar
- [x] **BUG-07** Align `updateUserStatus` enum with User model enum
- [x] **ARCH-06** Call `/api/auth/logout` in frontend logout function

---

### 🟠 Phase 2: Important Fixes
- [x] **SEC-08** Wrap email service in try/catch
- [x] **SEC-10** Stream CSV exports instead of loading into memory
- [x] **BUG-01** Fetch real orders in Profile page
- [x] **BUG-02** Wire consultation form to `/api/customer/consultations`
- [x] **BUG-03** Wire complaint form to `/api/customer/complaints`
- [x] **BUG-04** Conditionally show Login/Profile in mobile menu
- [x] **BUG-06** Replace hardcoded coupon with backend validation
- [x] **PERF-03** Fetch live categories for Shop filter dropdown
- [x] **PERF-04** Add pagination to Shop page
- [x] **INFRA-05** Gate MongoDB fallback to development only

---

### 🟡 Phase 3: Performance & Polish
- [x] **PERF-01** Combine home page product queries using `$facet`
- [x] **PERF-06** Batch stock deduction with `bulkWrite`
- [x] **PERF-07** Consolidate CSS files and remove duplicate selectors
- [x] **UX-01** Implement global toast notification system
- [x] **UX-02** Add consistent skeleton loading states
- [x] **UX-03** Add scroll-to-top on route change
- [x] **UX-07** Add dark mode toggle transition animation
- [x] **UX-08** Build visual order tracking timeline component
- [x] **ARCH-01** Add React Error Boundary
- [x] **ARCH-03** Extract shared `getStockStatus` utility

---

### 🟢 Phase 4: Features & Expansion
- [x] **FEAT-01** Real-time notifications (SSE)
- [x] **FEAT-02** Wishlist / Save for Later
- [x] **FEAT-03** Customer review submission on product pages
- [x] **FEAT-04** Address management page in Store
- [x] **FEAT-05** Area-based delivery fee calculation
- [x] **FEAT-06** Coupon validation API + frontend flow
- [x] **FEAT-07** PDF invoice generation
- [x] **FEAT-08** Dashboard revenue charts
- [x] **FEAT-10** Push notification (PWA Web Push)
- [x] **FEAT-11** Loyalty points at checkout
- [x] **UX-04** Gold floating center "Upload Rx" tab button
- [x] **UX-05** Product image swipe gallery
- [x] **UX-09** Illustrated empty states

---

### 🔵 Phase 5: DevOps & Quality
- [x] **INFRA-02** Create `.env.example`
- [x] **INFRA-03** Add pre-commit hooks (husky + lint-staged)
- [x] **INFRA-04** Set up GitHub Actions CI/CD
- [x] **INFRA-01** Docker health checks
- [x] **ARCH-04** Progressive TypeScript migration
- [x] **ARCH-05** Write automated tests (API integration + React component)

---

> [!IMPORTANT]
> **Estimated effort**: Phase 1 = ~2-3 days · Phase 2 = ~3-4 days · Phase 3 = ~4-5 days · Phase 4 = ~2-3 weeks · Phase 5 = ongoing
> 
> **Recommendation**: Complete Phases 1-2 before deploying to production. Phase 3 can be done in the first week post-launch. Phases 4-5 are expansion work.

---

*Generated by deep codebase analysis. All file references are clickable links to exact source locations.*

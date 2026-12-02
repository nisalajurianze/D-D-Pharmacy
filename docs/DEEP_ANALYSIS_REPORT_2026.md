# Premium Pharmacy Platform — Deep Analysis Report

> [!WARNING]
> **DEPRECATED:** This document is outdated. Please refer to [FULL_PROJECT_DEEP_AUDIT_2026-07-16.md](file:///D:/Projects/D&D%20Pharmacy/docs/FULL_PROJECT_DEEP_AUDIT_2026-07-16.md) for the active, comprehensive source of truth regarding the platform audit and security hardening roadmap.

> **Date:** 2026-07-02  
> **Scope:** API Backend, Store Frontend, Admin Dashboard, Mobile App, Infrastructure  
> **Audited Files:** ~120 source files, 27 models, 12 controllers, 8 route files, 7 middleware, 5 services, 19 store pages, 22 admin pages, 3 CSS files, Docker configs, CI/CD

---

## 1. Executive Summary

The Premium Pharmacy Platform is a **mature, production-ready full-stack system** with a solid monorepo architecture, comprehensive RBAC, robust order/inventory workflows, and a premium mobile-first UI. Most critical security issues from earlier audits have been resolved. The codebase demonstrates good separation of concerns, atomic stock operations, refresh token rotation, and proper audit logging.

**Overall Grade: B+ (Production-Ready with Reservations)**

| Category | Grade | Notes |
|----------|-------|-------|
| Architecture | A- | Clean monorepo, proper layering, 27 well-modeled collections |
| Security | B+ | Critical fixes applied; minor gaps remain |
| Performance | B | Home page optimized; dashboard & analytics still un-cached |
| Feature Completeness | A- | Nearly all requested features implemented |
| Code Quality | B+ | No TypeScript, some duplication, but good patterns |
| Testing | C+ | 7 API test files exist but no frontend tests |
| DevOps | B | Docker, CI/CD, Railway/Vercel ready; missing monitoring |
| Mobile | C+ | Responsive web is excellent; native app is just a wrapper |

---

## 2. Architecture Assessment

### 2.1 Strengths
- **Monorepo with npm workspaces** — clean separation of `apps/store`, `apps/admin`, `api`, and `apps/mobile`
- **27 MongoDB models** covering every domain: products, orders, prescriptions, inventory, branches, users, roles, coupons, subscriptions, content blocks, health tips, FAQs, audit logs, etc.
- **Middleware stack** is comprehensive: Helmet, CORS allow-listing, rate limiting, MongoDB sanitization, request size limits, state-changing origin guard, centralized error handling
- **RBAC with permission profiles** — roles + dynamic permission profiles via `Role` model, granular `PERMISSIONS` enum
- **Atomic stock operations** using `findOneAndUpdate` with `$inc` and `$gte` constraints — prevents race conditions
- **MongoDB transactions** for checkout, cancellation, and manual order flows via `withProductionTransaction`
- **Order status machine** with explicit transition rules and optimistic concurrency control
- **Audit logging** on all admin mutations with actor, IP, and user agent tracking
- **Private asset proxy** with `rewritePrivateAssetLinks` for secure Cloudinary media
- **PWA support** with service worker registration, manifest, offline skeleton states

### 2.2 Architecture Concerns
- **No TypeScript** — 120+ files, 17k+ lines, all JavaScript. Type safety would prevent many bugs and improve IDE experience.
- **No API versioning** — `/api/*` routes are flat. Adding `/api/v2/` later will require breaking changes.
- **No API documentation** — No Swagger/OpenAPI specs. New developers must read source code to understand endpoints.
- **Mobile app is a WebView wrapper** — `apps/mobile` uses Expo with `react-native-webview`. This is not a true native app; it offers no offline capability beyond the PWA.
- **No event-driven architecture** — Notifications, stock movements, and order updates are all synchronous inline calls. A message queue (Redis/Bull/BullMQ) would decouple heavy operations.
- **No read replicas** — All DB reads go to the primary. At scale, analytics and exports will compete with checkout traffic.

---

## 3. Feature Completeness Analysis

### 3.1 Implemented ✅
| Feature | Store | Admin | API | Notes |
|---------|-------|-------|-----|-------|
| Product catalog with variants | ✅ | ✅ | ✅ | Images, stock, prescriptions, categories |
| Cart & checkout | ✅ | ✅ | ✅ | Guest checkout, delivery/pickup, branch-aware |
| Prescription upload & review | ✅ | ✅ | ✅ | OCR assist, pharmacist workflow, guest uploads |
| Order management | ✅ | ✅ | ✅ | Full status machine, edit requests, cancellation, restocking |
| Inventory & stock tracking | ✅ | ✅ | ✅ | Atomic deduction, branch inventory, stock movements |
| User authentication | ✅ | ✅ | ✅ | JWT + refresh tokens, 2FA, Google OAuth, phone OTP |
| RBAC & admin roles | — | ✅ | ✅ | Permission profiles, fine-grained permissions |
| Coupons & discounts | ✅ | ✅ | ✅ | Usage limits, category/product restrictions |
| Loyalty points | ✅ | ✅ | ✅ | Earn + redeem at checkout |
| Address book | ✅ | ✅ | ✅ | Multiple addresses, default selection |
| Wishlist | ✅ | ✅ | ✅ | Full CRUD |
| Product reviews | ✅ | ✅ | ✅ | Customer submit + admin moderation |
| Real-time chat | ✅ | ✅ | ✅ | Socket.io, canned responses, admin chat panel |
| Notifications | ✅ | ✅ | ✅ | In-app + email + push (PWA + FCM) |
| Health tips & CMS | ✅ | ✅ | ✅ | Content blocks, advertising posts, FAQ |
| Analytics & reporting | — | ✅ | ✅ | Revenue, sales, inventory, prescription, customer analytics |
| Audit logs | — | ✅ | ✅ | All admin actions logged |
| Data export (CSV) | — | ✅ | ✅ | Streaming cursor, 7 export types |
| Invoice PDF + QR verification | ✅ | ✅ | ✅ | PDFKit generation, public verification endpoint |
| Payment gateway integration | ✅ | ✅ | ✅ | Webhook handling, hosted checkout sessions |
| Bank transfer receipt upload | ✅ | ✅ | ✅ | UploadAsset validation, approval workflow |
| Courier dispatch | ✅ | ✅ | ✅ | Generic courier API integration |
| Medicine subscriptions | ✅ | ✅ | ✅ | Recurring refill orders |
| Complaints & returns | ✅ | ✅ | ✅ | Customer submit + admin review |
| Staff shifts & tasks | — | ✅ | ✅ | Internal pharmacy operations |
| Supplier & purchase orders | — | ✅ | ✅ | Purchase order workflow |
| Branch management | — | ✅ | ✅ | Multi-branch support with inventory |
| CRM segments | — | ✅ | ✅ | Customer tagging, VIP/At Risk segments |
| PWA + offline support | ✅ | — | — | Service worker, manifest, offline skeletons |
| Push notifications (Web) | ✅ | — | ✅ | VAPID keys, Web Push API |
| Dark/light mode | ✅ | ✅ | — | CSS variable theme system |
| Sitemap & SEO | ✅ | — | — | Auto-generated sitemap.xml, robots.txt |

### 3.2 Missing / Incomplete Features ⚠️
| Feature | Gap | Priority |
|---------|-----|----------|
| **Native mobile app** | `apps/mobile` is just a WebView wrapper. No native navigation, offline storage, or push without PWA. | Medium |
| **Advanced search** | No Elasticsearch/Meilisearch. Full-text search relies on MongoDB `$text` + `$regex` which is limited at scale. | Medium |
| **Inventory forecasting** | No ML or statistical forecasting for reorder points. | Low |
| **Multi-currency** | All prices are single-currency (Rs.). | Low |
| **Advanced reporting scheduler** | No scheduled email reports for admins. | Low |
| **Product bulk import** | No CSV/Excel bulk product import endpoint. | Medium |
| **Chatbot AI** | `chatbotService.js` exists but likely uses rule-based or hardcoded responses. No LLM integration. | Low |
| **Video consults** | Telemedicine/video chat not implemented. | Low |
| **Delivery tracking map** | Courier tracking refreshes data but no visual map for customers. | Low |
| **Admin dashboard real-time charts** | Analytics pages exist but Dashboard overview shows static numbers only. | Low |
| **Subscription payment auto-renewal** | Medicine subscriptions exist but no auto-payment/cron billing cycle. | Medium |
| **Promotional email campaigns** | No bulk email campaign tool for admins. | Low |
| **Advanced inventory: barcode scanning** | No barcode/QR scanner integration for stock operations. | Low |

---

## 4. Security Audit

### 4.1 🔴 Critical (Fix Before Production)
| ID | Issue | File | Status |
|----|-------|------|--------|
| SEC-01 | ~~Stock race condition~~ | `orderController.js` | **FIXED** — Atomic `$inc` with `$gte` guard |
| SEC-02 | ~~No stock validation at checkout~~ | `orderController.js` | **FIXED** — `availableStock < item.quantity` check |
| SEC-03 | ~~JWT 7-day expiry without refresh~~ | `auth.js` | **FIXED** — 15m access + refresh token rotation |
| SEC-04 | ~~Prescription mass assignment~~ | `prescriptionController.js` | **FIXED** — Explicit field mapping |
| SEC-05 | ~~Chatbot no rate limit~~ | `publicRoutes.js` | **FIXED** — `messageRateLimiter` applied |
| SEC-06 | ~~CRUD mass assignment~~ | `crudController.js` | **FIXED** — `sanitizeBody` with blocked fields + actor fields |
| SEC-07 | ~~Payment receipt accepts any URL~~ | `orderController.js` | **FIXED** — Validates `UploadAsset` ownership, purpose, and access |
| SEC-08 | ~~Order number collision~~ | `orderController.js` | **FIXED** — `crypto.randomBytes(2)` suffix added |
| SEC-09 | ~~PasswordChangedAt race on registration~~ | `User.js` | **FIXED** — `if (!this.isNew)` guard in pre-save hook |

**Current Critical Status:** All previously identified critical issues have been resolved. No new critical vulnerabilities detected.

### 4.2 🟠 High-Priority Security Concerns
| ID | Issue | Impact | Recommendation |
|----|-------|--------|----------------|
| SEC-10 | **No HSTS header** | SSL stripping attacks possible | Add `strictTransportSecurity` to Helmet config with `maxAge: 63072000` |
| SEC-11 | **No Content-Security-Policy** | XSS risk from injected scripts | Configure Helmet CSP with strict `script-src`, `img-src`, `connect-src` |
| SEC-12 | **No request signing for webhooks** | Payment webhook uses simple string comparison only | Add HMAC-SHA256 signature verification with timestamp tolerance |
| SEC-13 | **Admin export no authorization check** | Any authenticated user with export URL could download CSV | Add `authorize` middleware specifically on `/api/admin/export/:type` |
| SEC-14 | **Generic CRUD `remove` doesn't cascade** | Deleting a product leaves orphaned cart items, wishlist entries, order items | Add `beforeRemove` hooks for critical models or implement soft delete |
| SEC-15 | **No IP-based anomaly detection** | Brute force attempts from rotating IPs won't trigger alerts | Consider rate-limiting by user email + IP combination, or use a WAF |
| SEC-16 | **`stateChangingOriginGuard` bypass on missing origin** | Non-browser clients (curl, scripts) skip origin validation entirely | Add API key requirement for non-browser state-changing requests |
| SEC-17 | **No API request signing** | No way to verify request integrity from mobile clients | Optional but recommended for high-security endpoints |
| SEC-18 | **Email verification token not single-use** | If email is forwarded, link can be reused | Clear `emailVerificationTokenHash` immediately after verification |
| SEC-19 | **Referral code enumeration risk** | `generateReferralCode` brute-forces 6 attempts; could be enumerated | Consider longer codes or rate-limiting code generation |
| SEC-20 | **No database encryption at rest** | Sensitive fields (healthProfile, internalNotes) stored as plaintext | Enable MongoDB Client-Side Field Level Encryption for PII/PHI |

### 4.3 🟡 Medium Security Concerns
| ID | Issue | Recommendation |
|----|-------|----------------|
| SEC-21 | **Audit logs for GET reads** | Some admin GET routes still log `auditAction` creating noise — remove read-only audit logs |
| SEC-22 | **No session/device management** | Users cannot view or revoke active sessions from Profile | Add "Active Sessions" list with revoke capability |
| SEC-23 | **`twoFactorSecretEncrypted` uses JWT_SECRET as key** | If JWT_SECRET is compromised, 2FA secrets are compromised too | Use a separate `ENCRYPTION_KEY` for 2FA secrets |
| SEC-24 | **No rate limiting on `/auth/session`** | Could be used for user enumeration | Add relaxed rate limit (e.g., 60/min) |
| SEC-25 | **File upload size limit is 8MB** | Could be abused for DoS | Consider lower limit for non-receipt uploads (5MB) |
| SEC-26 | **Cloudinary URLs are public** | Private uploads use `access: private` but URL is still public if leaked | Consider signed URLs with expiration for truly sensitive uploads |
| SEC-27 | **No data retention policy** | Audit logs, notifications, and old orders accumulate forever | Implement TTL indexes or scheduled cleanup for old data |

---

## 5. Performance Gaps

### 5.1 🔴 Critical Performance Issues
| ID | Issue | Impact | Recommendation |
|----|-------|--------|----------------|
| PERF-01 | **Dashboard overview makes 11 DB queries with NO caching** | Every admin dashboard load hits MongoDB 11+ times | Add `cacheMiddleware(30s)` to `/api/admin/dashboard` |
| PERF-02 | **Home page makes 6 parallel queries, still no cache** | High-traffic home page queries DB every time | Add `cacheMiddleware(60s)` to `/api/home` with cache invalidation on content updates |
| PERF-03 | **Analytics aggregations run on every request** | Revenue, sales, and customer analytics are expensive | Cache analytics results for 5-15 minutes; add `?refresh=true` override |
| PERF-04 | **No database connection pooling tuning** | Default Mongoose pool size (5) may bottleneck under load | Set `maxPoolSize: 20` in production, monitor connection metrics |
| PERF-05 | **No query result pagination on large collections** | Some admin list endpoints may load large datasets | Verify all `list` endpoints use `skip`/`limit` consistently |

### 5.2 🟠 High-Priority Performance Issues
| ID | Issue | Recommendation |
|----|-------|----------------|
| PERF-06 | **Product search uses `$regex` not `$text` index** | Text indexes are defined but `$regex` can't use them. Replace with `$text` where possible, or add Meilisearch |
| PERF-07 | **Levenshtein `didYouMean` runs in JS on every empty search** | Caches 100 product names and runs string distance. Pre-compute or use a trie/suggestion index |
| PERF-08 | **No CDN for static assets** | Store/admin static assets served from Vercel edge. Consider Cloudflare or CloudFront for global acceleration |
| PERF-09 | **No image lazy loading on above-fold** | Home page loads 60+ product images simultaneously. Add `loading="lazy"` and responsive `srcset` |
| PERF-10 | **No API response compression** | Express doesn't enable gzip/brotli by default. Add `compression` middleware |
| PERF-11 | **Order lookup by email is unindexed** | `Order.findOne({ orderNumber, "customerSnapshot.email": email })` needs compound index on `(orderNumber, "customerSnapshot.email")` |
| PERF-12 | **Chat message polling vs true real-time** | Chat uses Socket.io but notifications require page refresh. Implement SSE for live notifications |
| PERF-13 | **No Redis for session/cache** | `REDIS_URL` is supported but defaults to in-memory. In-memory cache doesn't share across Railway replicas |

### 5.3 🟡 Medium Performance Issues
| ID | Issue | Recommendation |
|----|-------|----------------|
| PERF-14 | **CSS bundle is 150KB+ combined** | Three overlapping CSS files. Consolidate and purge unused selectors with PurgeCSS |
| PERF-15 | **No HTTP/2 Server Push or prefetch** | Add `<link rel="prefetch">` for likely next routes, preconnect to API and Cloudinary |
| PERF-16 | **No request deduplication on frontend** | Multiple components fetching same data may duplicate requests. Use SWR or React Query |
| PERF-17 | **Mobile app WebView has no caching strategy** | Each app open reloads the entire web app. Add service worker caching inside WebView or implement native caching |
| PERF-18 | **No DB query explain plan monitoring** | Add slow query logging (`mongoose.set('debug', ...)` in dev) and production APM |

---

## 6. Code Quality & Maintainability

### 6.1 Strengths
- Consistent async/await patterns with `asyncHandler` wrapper
- Centralized error handling with `ApiError` class
- Zod validation schemas on nearly all routes
- Good use of MongoDB aggregation pipelines for analytics
- Proper use of `select: false` for sensitive fields
- `.env` validation with Zod schema at startup — prevents misconfiguration
- `withProductionTransaction` abstraction for atomic DB operations
- `cache.invalidatePattern` used on mutations to keep caches fresh

### 6.2 Weaknesses
| Issue | Severity | File(s) | Fix |
|-------|----------|---------|-----|
| **No TypeScript** | Medium | Entire codebase | Gradual migration: start with API models and utils |
| **No automated frontend tests** | Medium | `apps/store`, `apps/admin` | Add Vitest + React Testing Library + MSW |
| **Duplicated `getStockStatus`** | Low | Fixed in `utils/stock.js` | ✅ Already extracted |
| **Magic numbers** | Low | Multiple controllers | Extract to constants (e.g., `MAX_SAVED_SEARCHES = 8`) |
| **Hardcoded monthly revenue target** | Low | `analyticsController.js:69` | Move to `Settings` model or env variable |
| **No JSDoc / inline documentation** | Low | Controllers | Add function documentation for public APIs |
| **Deep nesting in some controllers** | Low | `orderController.js` | Extract helper services (e.g., `CouponService`, `LoyaltyService`) |
| **No API contract tests** | Medium | API | Add `supertest` integration tests for all route files |
| **React Context overuse** | Low | Store app | Auth + Cart + Theme + Toast are all contexts. Consider Zustand/Jotai for non-UI state |
| **No error boundary in admin** | Low | `admin/src/App.jsx` | Add `ErrorBoundary` wrapper like store app |

---

## 7. UX/UI Recommendations

### 7.1 Implemented Well ✅
- Mobile-first responsive design with bottom tab bar
- Dark/light mode with CSS variable tokens
- Skeleton loading states on Shop and Home
- Toast notification system
- Scroll-to-top on route change
- Error boundaries on store app
- Product image swipe gallery
- Visual order tracking timeline
- Illustrated empty states
- Pulsing stock micro-badges
- Floating center "Upload Rx" button on mobile tab bar
- Gold accent color system consistent across both themes
- Admin tables collapse to card rows on mobile

### 7.2 Recommended Improvements
| Priority | Recommendation | Effort |
|----------|---------------|--------|
| High | **Add "Quick Reorder" button on order details** | 1-2 days |
| High | **Show delivery ETA on checkout confirmation** | 1-2 days |
| Medium | **Add product comparison feature** | 3-5 days |
| Medium | **Implement "Recently Viewed" carousel on home** | 2-3 days |
| Medium | **Add voice search on mobile** | 2-3 days |
| Medium | **Add "Notify me when back in stock" button** | 2-3 days |
| Low | **Add product video support** | 2-3 days |
| Low | **Add "Live Chat" availability indicator** | 1-2 days |
| Low | **Add pharmacy branch locator with map** | 3-5 days |
| Low | **Add prescription auto-reminder (refill due)** | 2-3 days |
| Low | **Admin: drag-and-drop category reordering** | 2-3 days |
| Low | **Admin: bulk product actions (publish/unpublish)** | 2-3 days |

---

## 8. Infrastructure & DevOps

### 8.1 Strengths
- Docker + Docker Compose for local development
- Railway-ready Dockerfile with HEALTHCHECK and non-root user
- GitHub Actions CI/CD with build and test pipeline
- Vercel deployment config for both frontend apps
- MongoDB tools (mongodump/mongorestore) baked into Docker image
- `.env.example` with comprehensive variable documentation
- Pre-commit hooks with husky + lint-staged
- Zod-based env validation prevents startup with bad config

### 8.2 Gaps
| Issue | Priority | Recommendation |
|-------|----------|----------------|
| **No monitoring/logging aggregation** | High | Add Sentry for error tracking, or Logtail/Datadog for logs |
| **No application metrics** | Medium | Add Prometheus metrics endpoint or integrate with Railway metrics |
| **No database backup automation** | Medium | The `BackupRun` model exists but no cron job is wired. Add `node-cron` scheduled backup task |
| **No staging environment config** | Medium | Add `docker-compose.staging.yml` with separate DB and env |
| **No automated security scanning** | Medium | Add `npm audit` and Snyk/Dependabot to CI pipeline |
| **No load testing** | Low | Add k6 or Artillery scripts for checkout flow stress testing |
| **No blue/green deployment** | Low | Railway doesn't natively support this; consider Docker Swarm or Kubernetes later |
| **SSL/TLS termination unclear** | Medium | Ensure Railway handles TLS termination; verify HSTS headers |
| **No DDoS protection** | Medium | Consider Cloudflare in front of Vercel + Railway for DDoS mitigation |
| **Missing `.env.docker` in repo** | Low | Add `.env.docker.example` documentation (already exists) |

---

## 9. Compliance & Pharmacy Safety

### 9.1 Strengths
- Prescription medicines require admin/pharmacist review before order confirmation
- Chatbot/auto-reply redirects medical questions to pharmacist review
- No automatic diagnosis or dosage advice
- Health profile stores allergies and chronic conditions
- Order status explicitly shows "Under Review" for prescription items
- Payment gateway blocked until prescription items are approved

### 9.2 Compliance Gaps
| Issue | Priority | Recommendation |
|-------|----------|----------------|
| **No HIPAA/GDPR data deletion endpoint** | High | Add `DELETE /api/customer/me` for full account + data erasure (GDPR Right to Erasure) |
| **No data processing consent tracking** | Medium | Add consent timestamps for marketing emails, cookies, etc. |
| **No audit log for data access** | Medium | Log who accessed/exported customer health data (PHI access logging) |
| **No prescription expiry enforcement** | Low | `prescriptionExpiresAt` is checked but not automatically expired by cron |
| **No pharmacist license verification** | Low | `doctor.licenseNumber` is stored but not validated against any registry |

---

## 10. Prioritized Fix Roadmap

### Phase 1: Security Hardening (1 week)
- [ ] SEC-10: Add HSTS header to Helmet
- [ ] SEC-11: Configure Content-Security-Policy
- [ ] SEC-12: Implement HMAC-SHA256 webhook verification
- [ ] SEC-13: Add authorization check on export routes
- [ ] SEC-14: Add soft delete or cascade hooks for product deletion
- [ ] SEC-18: Make email verification token single-use
- [ ] SEC-20: Evaluate MongoDB Client-Side FLE for PII

### Phase 2: Performance (1 week)
- [ ] PERF-01: Add `cacheMiddleware` to dashboard overview
- [ ] PERF-02: Add `cacheMiddleware` to home content
- [ ] PERF-03: Cache analytics endpoints with 5-15 min TTL
- [ ] PERF-04: Tune MongoDB connection pool size
- [ ] PERF-06: Replace `$regex` search with `$text` or add Meilisearch
- [ ] PERF-10: Add response compression middleware
- [ ] PERF-11: Add compound index on `Order(orderNumber, customerSnapshot.email)`
- [ ] PERF-13: Enable Redis in production for shared caching

### Phase 3: Quality & Testing (1-2 weeks)
- [ ] Add frontend tests (Vitest + React Testing Library)
- [ ] Add API contract/integration tests for all route files
- [ ] Add error boundary to admin app
- [ ] Begin gradual TypeScript migration (start with `api/src/utils/`)
- [ ] Add API documentation (Swagger/OpenAPI)
- [ ] Add monitoring (Sentry or Logtail)

### Phase 4: Features & Polish (2-3 weeks)
- [ ] Native mobile app (proper React Native, not WebView)
- [ ] Bulk product import (CSV/Excel)
- [ ] "Back in stock" notifications
- [ ] Pharmacy branch locator with map
- [ ] Admin bulk actions on products
- [ ] Scheduled email reports for admins
- [ ] Advanced search with Meilisearch/Elasticsearch
- [ ] Delivery tracking map for customers

### Phase 5: Compliance & Scale (ongoing)
- [ ] GDPR data deletion endpoint
- [ ] Consent tracking system
- [ ] PHI access audit logging
- [ ] Automated database backups (cron job)
- [ ] Blue/green deployment strategy
- [ ] Load testing and capacity planning

---

## 11. Final Verdict

This is a **genuinely impressive pharmacy platform** that has evolved from a starter project into a production-capable system. The developers have systematically addressed most critical security issues, implemented a comprehensive feature set, and maintained a clean architecture.

**The top 3 priorities for going live:**
1. **Cache the dashboard and home endpoints** — these will be your first bottlenecks under load
2. **Add HSTS + CSP headers** — easy security wins with Helmet configuration
3. **Enable Redis caching in production** — the in-memory cache won't work across Railway replicas

**The top 3 priorities for long-term success:**
1. **TypeScript migration** — at this scale, type safety pays dividends
2. **Proper native mobile app** — the WebView wrapper is a liability for user experience
3. **Monitoring and alerting** — you can't improve what you can't measure

---

*Report compiled from comprehensive codebase analysis. All file references are based on source code as of 2026-07-02.*

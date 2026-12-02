# Full Project Deep Audit and Remediation Report

**Project:** Premium Pharmacy Web Platform  
**Snapshot date:** 2026-07-16  
**Workspace:** D:/Projects/D&D Pharmacy  
**Audit status:** Complete for the current local source snapshot  
**Document authority:** This report supersedes older audit/checklist files when their claims conflict with current evidence.

## 1. Executive verdict

The repository is a substantial, working pharmacy platform rather than a starter template. The customer store, admin dashboard, Express API, MongoDB models, upload/email/payment adapters, Docker deployment files, and an auxiliary Expo mobile client are all present.

After this audit and repair pass:

- The store production build passes.
- The admin production build passes.
- The API syntax build passes.
- The API suite passes 43 tests with 0 failures.
- Playwright passes 6 smoke tests across desktop Chromium and a Pixel 7 profile.
- The authenticated visual crawler passes all 144 page/viewport cases with no navigation, console, request, HTTP, overflow, broken-image, duplicate-ID, or unlabeled-control failures.
- Production dependency audit moved from 11 advisories to 0 known production advisories after the lockfile update.
- The reported broken-looking admin experience is no longer reproducible in the current build and dev session. The complete authenticated admin route set renders with loaded styles and clean browser telemetry.

**Local/demo readiness:** Strong. The platform is ready for portfolio demonstrations and further product work.

**Production readiness:** Conditional. Do not launch with real prescription documents or regulated medicine workflows until the P0 release gates in section 8 are closed, especially real PDF malware scanning, production integration validation, privacy/legal workflows, and production-domain configuration.

## 2. Severity model

| Priority | Meaning |
|---|---|
| P0 | Release blocker for real customers, prescription data, money, or regulated operations |
| P1 | High-priority reliability, security, scale, or operational weakness |
| P2 | Important maintainability, UX, performance, or test-quality improvement |
| P3 | Useful polish or future enhancement |

## 3. Evidence and scope

### 3.1 Repository inventory

The reviewed source contains approximately:

- 219 JavaScript, JSX, TypeScript, TSX, and CSS source files
- 39,684 source lines
- 37 API model files
- 25 API controller files
- About 175 explicit API route declarations
- 29 tested store routes
- 43 tested authenticated admin routes
- 1 separate 636-line Expo mobile prototype outside the root npm workspaces

Largest current modules include:

| File | Lines | Observation |
|---|---:|---|
| apps/store/src/styles/layout.css | 3,334 | Large global layout surface |
| apps/admin/src/premium.css | 2,678 | Large admin styling surface |
| apps/store/src/styles/components.css | 2,412 | Large component styling surface |
| apps/store/src/pages/ProductDetails.jsx | 827 | Many product workflows in one page |
| api/src/routes/customerRoutes.js | 813 | Broad route ownership |
| api/src/controllers/authController.js | 726 | High-risk domain concentrated in one file |
| api/src/routes/adminRoutes.js | 720 | Broad admin routing surface |
| apps/store/src/pages/Profile.jsx | 686 | Many account workflows in one page |
| api/src/controllers/productController.js | 641 | Catalog and inventory concerns combined |
| apps/mobile/App.js | 636 | Entire mobile prototype in one file |

### 3.2 Audit methods

The assessment used:

1. Static repository inventory and architecture tracing.
2. Route, controller, model, middleware, environment, deployment, and integration review.
3. Authentication, RBAC, cookie, input-validation, upload, payment, CORS, rate-limit, and audit-log review.
4. Production builds for API, store, and admin.
5. API tests and workflow regression tests.
6. Production dependency audit and remediation.
7. Authenticated browser crawling with seeded data at:
   - Desktop: 1440 x 900
   - Mobile: 390 x 844
8. Per-page checks for navigation failures, redirects, console errors, page exceptions, failed requests, HTTP errors, horizontal overflow, broken images, missing accessible names, duplicate IDs, and clipped text.
9. Playwright smoke checks on desktop Chromium and Pixel 7.
10. Syntax bundling of the standalone Expo App.js with the installed esbuild toolchain.

### 3.3 Audit limits

This is an exhaustive local source and runtime audit of the current snapshot, but it is not a formal penetration test, legal opinion, medical-device certification, or live infrastructure certification.

The following were not proven end to end:

- Real Cloudinary upload and moderation behavior
- Real Resend delivery and reputation configuration
- Real PayHere sandbox/live settlement
- Real SMS/Twilio delivery
- Real courier dispatch and tracking
- Real backup provider upload and restore
- Real Turnstile challenge validation
- Real Firebase Cloud Messaging delivery
- Real Redis high-availability behavior
- Railway and Vercel deployments with final domains
- Production MongoDB replica-set transaction behavior
- Mobile behavior on physical iOS/Android devices
- Dynamic chat, complaint, review, and product-question detail pages without seeded detail records
- Load, soak, chaos, and disaster-recovery testing

## 4. Architecture assessment

### 4.1 Runtime shape

Customer Store and Admin Dashboard call the same Express API. The API owns MongoDB access and integrates with Cloudinary, Resend, payment, SMS, courier, push, cache, and backup providers.

Flow:

Customer Store / Admin Dashboard / Expo Mobile  
-> Express API and authorization middleware  
-> Controllers and domain services  
-> MongoDB  
-> Cloudinary / Resend / PayHere / SMS / Courier / FCM / Redis / Backup provider

### 4.2 Architecture strengths

- Store and admin are separate React/Vite applications.
- Shared backend ownership prevents clients from directly mutating MongoDB.
- Admin routes are protected by authentication and admin-role middleware, with fine-grained permission checks on sensitive endpoints.
- Order and inventory workflows use transaction helpers where production consistency requires them.
- Private upload delivery is proxied through expiring authenticated URLs.
- MongoDB indexes exist across important search, status, date, stock, and ownership fields.
- Production automatic index creation is disabled and a dedicated index creation command exists.
- The API Docker image runs as a non-root user and includes a health check.
- Customer-facing routes are code-split into small Vite chunks.
- Store and admin share a restrained gold/white/ash and dark-mode design language.
- Pharmacy safety is represented in order state transitions and chatbot guardrails rather than left entirely to frontend text.

## 5. Requirement coverage

| Requirement | Current state | Evidence / limitation |
|---|---|---|
| Customer React store | Implemented and locally verified | 29 routes at desktop and mobile |
| React admin dashboard | Implemented and locally verified | 43 authenticated routes plus login smoke test |
| Node.js / Express API | Implemented | Controllers, services, middleware, tests |
| MongoDB | Implemented | 37 model files, indexes, transaction helper |
| Cloudinary uploads | Wired | Live account and malware pipeline not verified |
| Resend email | Wired | Live delivery not verified |
| Vercel frontends | Configured | Final domains, headers, and env values not verified |
| Railway backend | Configured | railway.json selects API Docker service |
| Dockerized backend | Implemented | Non-root and health check; reproducibility issue remains |
| Light/dark themes | Implemented | Tested during page rendering |
| Mobile-first behavior | Implemented for web | 390 x 844 crawl has no overflow |
| Secure admin routes | Implemented | Authentication, roles, permissions |
| Prescription review safety | Implemented | Human review state, no automatic clinical advice |
| Audit logs | Implemented | Important actions create audit records |
| Auxiliary native mobile app | Prototype exists | Standalone, no lockfile/tests/CI/device verification |

## 6. Fixes completed in this audit

| ID | Confirmed problem | Resolution |
|---|---|---|
| FIX-001 | Local store code had mixed API fallbacks, including port 5001 while root local API runs on 5000 | Normalized Shell and invoice-download fallbacks to http://localhost:5000/api |
| FIX-002 | Payment session advertised /api/payment/webhook, but the mounted callback is /api/webhooks/payment | Corrected notify_url, normalized trailing slashes, added regression coverage |
| FIX-003 | Missing /placeholder.svg caused build/runtime asset failures | Added store and admin placeholder SVG assets |
| FIX-004 | Checkout progress bar produced a 2px mobile horizontal overflow | Constrained width with parent-safe horizontal space |
| FIX-005 | Health Tips filters rendered as native, visually inconsistent buttons | Added complete theme-aware hover, focus, and active styling |
| FIX-006 | Health-tip images had empty alternative text | Added meaningful article-specific alt text |
| FIX-007 | Browser crawl found 137 unlabeled control instances before remediation | Added labels or accessible names across store/admin forms, searches, filters, dates, ranges, uploads, JSON editors, and icon actions |
| FIX-008 | Generic admin tables showed awkward mobile STATUS / No records rows | Added dedicated loading, empty, and error states outside the table body |
| FIX-009 | Resource table initially showed an empty table before its first request | Initial loading state now starts true |
| FIX-010 | Admin settings labels were not associated with controls and checkboxes looked inconsistent | Added stable IDs, associated labels, checkbox controls, constraints, and placeholders |
| FIX-011 | Numeric setting value 0 rendered as blank | Changed numeric binding from truthy fallback to nullish fallback |
| FIX-012 | Unconfigured Google sign-in showed developer setup text and a dangling or divider | Provider UI and divider now render only when configured |
| FIX-013 | Admin pages could be indexed by crawlers | Added noindex, nofollow, noarchive metadata |
| FIX-014 | Existing Playwright tests swallowed all failures and could pass when servers were absent | Removed catch-all suppression, added real assertions and managed web servers |
| FIX-015 | Browser smoke tests covered desktop only | Added a Pixel 7 project and responsive cart behavior assertions |
| FIX-016 | Root Playwright shim failed on Windows because the workspace path contains an ampersand | Root script now calls the local Node CLI directly |
| FIX-017 | CI ran no browser regression suite | Added Playwright smoke execution and explicit Chromium installation |
| FIX-018 | Mobile README used an invalid root-workspace command | Corrected standalone installation/start instructions |
| FIX-019 | Production dependency audit reported 11 advisories | Updated lockfile dependencies; final production audit reported 0 |
| FIX-020 | Reported admin styling/runtime state was not release-verifiable | Rebuilt admin, ran all authenticated routes in two viewports, and left a verified local server running |

### 6.1 Network error interpretation

The earlier browser messages represent two different conditions:

- ERR_CONNECTION_REFUSED on port 5051 means no API process was listening at the configured address. This is a runtime/environment mismatch, not an authentication rejection.
- HTTP 401 from port 5000 means the API was reachable and intentionally rejected the supplied login/session credentials.

The root local development mode now uses API port 5000 consistently. Docker Compose intentionally maps container port 5000 to host port 5001 and supplies VITE_API_BASE_URL explicitly, so the two modes must not share an incorrect frontend env file.


## 7. Page-by-page visual and runtime audit

### 7.1 Final aggregate result

The final authenticated crawler executed 144 cases:

- 29 store routes x 2 viewports = 58 cases
- 43 admin routes x 2 viewports = 86 cases
- Total = 144 cases

| Browser signal | Final result |
|---|---:|
| Navigation errors | 0 |
| Unexpected login redirects | 0 |
| Console errors | 0 |
| Unhandled page errors | 0 |
| Request failures | 0 |
| HTTP error responses | 0 |
| Horizontal overflow | 0 |
| Broken images | 0 |
| Unlabeled controls | 0 |
| Duplicate IDs | 0 |
| Cases with detected clipped text | 86 |

The 86 clipped-text cases are intentional admin workspace-description ellipses. Six long navigation descriptions are constrained so the sidebar remains scannable. They do not overlap adjacent controls or content.

Additional advisory signals:

- 18 page cases contain an image without intrinsic width/height attributes: 10 store placeholder uses, 6 admin placeholder uses, and 2 pharmacist-avatar uses. Stable CSS dimensions prevented visible layout movement in this run, but intrinsic sizing remains a P2 Core Web Vitals improvement.
- The crawler uses a strict 44 x 44 advisory target. Many compact navigation controls are 34-40px while still meeting the WCAG 2.2 AA 24px target-size minimum or spacing exception. No incoherent overlap was found. Increasing compact touch targets to 44px remains a polish recommendation.

### 7.2 Store route matrix

All entries below passed at both 1440 x 900 and 390 x 844 unless a limitation is noted.

| Route | Status | What was checked |
|---|---|---|
| / | PASS | Hero, navigation, product content, footer, chatbot, responsive layout |
| /shop | PASS | Search, category/brand/tag filters, price controls, sort, grid/list controls |
| /products/:slug | PASS | Seeded product detail, gallery, price, variants, quantity, reviews, safety state |
| /cart | PASS | Cart content, quantity actions, empty behavior, desktop drawer/mobile page |
| /checkout | PASS after fix | Step layout, form surface, empty-cart behavior, mobile overflow |
| /chat | PASS | Chat list/empty state, chatbot input, attachments and rating controls |
| /prescription | PASS | Private upload form, human-review language, responsive controls |
| /prescription/history | PASS | Authenticated history, status presentation, empty state |
| /profile | PASS | Account panels, order/account navigation, responsive profile layout |
| /profile/addresses | PASS | Address book list/form controls and empty states |
| /wishlist | PASS | Product cards, stock/prescription states, responsive layout |
| /orders/:id | PASS | Seeded order detail, status, invoice/edit-request controls |
| /order-lookup | PASS | Guest lookup form and state handling |
| /notifications | PASS | Notification list, filters/actions, empty behavior |
| /product-questions | PASS | Customer question list and create workflow surface |
| /reviews | PASS | Review list/form controls, rating accessible names |
| /medicine-subscriptions | PASS | Recurring request list/create flow and safety text |
| /complaints | PASS | Complaint list/create flow, states, responsive layout |
| /health-tips | PASS after fix | Filter controls, article cards, image alt text |
| /about | PASS | Content sections and responsive media |
| /contact | PASS after fix | Associated labels, department and message controls |
| /faq | PASS | Accordion/content layout |
| /login | PASS after fix | Password/phone modes, conditional Google UI, Turnstile surface |
| /forgot-password | PASS | Recovery form and status states |
| /reset-password | PASS | Token/password form surface |
| /verify-email | PASS | Verification state surface |
| /privacy | PASS | Policy content layout |
| /terms | PASS | Terms content layout |
| unknown route | PASS | Not-found page renders without browser/runtime errors |

Store dynamic-route limitation:

- A real seeded product detail and order detail were tested.
- No seeded active chat existed, so /chat/:id was not executed with a live conversation record.
- External provider completion states, such as actual payment return and real upload moderation, were not executed.

### 7.3 Admin route matrix

All entries below passed at both tested viewports using an authenticated super-admin session.

| Route | Status | What was checked |
|---|---|---|
| /admin/dashboard | PASS | KPI cards, chart, feature groups, quick navigation |
| /admin/orders | PASS after fix | Search/status controls, table/cards, bulk actions, empty state |
| /admin/prescriptions | PASS | Review queue, status controls, expiry and workflow surface |
| /admin/manual-orders | PASS | Pharmacy-created order form and responsive composition |
| /admin/products | PASS after fix | Search, CRUD surface, CSV import, forms, image controls |
| /admin/categories | PASS after fix | Search, hierarchy/reorder, category editor |
| /admin/inventory | PASS | Stock summary, low-stock/expiry tabs, movement views |
| /admin/users | PASS after fix | Search, role/status filters, CSV import, customer/staff surface |
| /admin/roles | PASS | Role and permission management |
| /admin/product-questions | PASS | Moderation list and empty state |
| /admin/chat | PASS | Conversation queue/list and responsive state |
| /admin/canned-responses | PASS | Shared resource CRUD surface |
| /admin/complaints | PASS | Complaint queue/list and state presentation |
| /admin/reviews | PASS | Review moderation list and actions |
| /admin/payments | PASS | Payment records and status surface |
| /admin/receipts | PASS | Receipt list and resource state |
| /admin/analytics | PASS after fix | Date/comparison controls, charts, summaries |
| /admin/revenue | PASS | Revenue metrics and reporting surface |
| /admin/customer-analytics | PASS | Customer metrics and segmentation presentation |
| /admin/content | PASS after fix | CMS editor and accessible hero-image upload |
| /admin/advertising-posts | PASS | Promotion resource editor/list |
| /admin/health-tips | PASS | Health content resource editor/list |
| /admin/footer | PASS | Footer content/settings editor |
| /admin/notifications | PASS | Notification resource list/editor |
| /admin/notification-templates | PASS after fix | Search, template list/editor |
| /admin/coupons | PASS after fix | Search, coupon list/create/edit |
| /admin/suppliers | PASS after fix | Search, supplier list/editor |
| /admin/purchase-orders | PASS | Purchase-order lifecycle surface |
| /admin/branch-settings | PASS after fix | Associated settings controls and checkbox design |
| /admin/delivery-settings | PASS after fix | Fees, thresholds, areas, and zero-value rendering |
| /admin/loyalty | PASS after fix | Earning/redeeming settings and zero-value rendering |
| /admin/consultations | PASS after fix | Search, status/view controls, request form |
| /admin/availability | PASS | Pharmacist/staff availability resource surface |
| /admin/tasks | PASS after fix | Search, status/priority controls, task editor |
| /admin/staff-shifts | PASS | Shift resource list/editor |
| /admin/medicine-subscriptions | PASS | Recurring request review/resource surface |
| /admin/crm | PASS | Segment metrics and notification surface |
| /admin/branches | PASS | Branch resource list/editor |
| /admin/branch-inventory | PASS | Branch stock resource surface |
| /admin/audit-logs | PASS after fix | Search/action/target filters and export action |
| /admin/exports | PASS after fix | Date controls, exports, backup/restore surface |
| /admin/advanced-settings | PASS after fix | Associated settings controls and consistent states |
| /admin/upload-policy | PASS | Upload-purpose policy resource surface |

Admin login was tested separately by Playwright on desktop and Pixel 7 and passed.

Admin dynamic-detail limitation:

- List/queue pages for chat, product questions, complaints, and reviews passed.
- Seed data did not provide detail records for /admin/chat/:id, /admin/product-questions/:id, /admin/complaints/:id, or /admin/reviews/:id. Their bundles compile, but a full live-record interaction test remains required.

### 7.4 Visual issues that are no longer present

The final run found none of the following:

- Raw unstyled admin navigation like the supplied screenshot
- Text/control overlap
- Horizontal page scrolling
- Broken placeholder images
- Native-looking Health Tips filters
- Fake STATUS labels on mobile empty tables
- Developer-only Google setup messages in user-facing login
- Dangling social-login divider
- Missing accessible names on rendered form and icon controls
- Console or failed-network noise on the audited routes


## 8. Open findings and required recommendations

## 8.1 P0 release blockers

### P0-SEC-001: PDF malware scanning is a stub

**Evidence**

- api/src/services/uploadService.js:12 defines scanBufferForMalware.
- api/src/services/uploadService.js:16 always returns false.
- Images can request Cloudinary aws_rek moderation, but PDF/raw uploads only receive MIME/magic-byte validation plus the stub scanner.

**Impact**

A syntactically valid PDF containing malicious content can enter prescription storage. Magic-byte validation proves file type, not safety. This is unacceptable for real prescription uploads or staff downloads.

**Required remediation**

- Put new files into quarantine.
- Submit PDF/raw content to ClamAV or a managed malware-scanning provider.
- Fail closed on scanner timeout, outage, unknown result, or positive result.
- Promote only clean objects to the private accessible location.
- Record scan engine, signature version, result, timestamp, uploader, and object ID.
- Alert administrators on positive or repeated failed scans.
- Add clean, EICAR, malformed, timeout, and provider-failure tests.

**Done when**

No private prescription PDF can be accessed before a recorded clean scan result, and all failure modes are tested to deny access.

### P0-REL-001: Production integrations are wired but not certified end to end

**Evidence**

Adapters and environment definitions exist for Cloudinary, Resend, PayHere, SMS, courier, Turnstile, FCM, Redis, and presigned backup storage. The local run intentionally used local MongoDB fallback and did not use production provider credentials.

**Impact**

Compilation proves interface compatibility, not credentials, webhooks, DNS, CORS, provider permissions, retries, quotas, or settlement behavior. A real launch could fail after checkout, silently lose notifications, or leave uploads/backups unavailable.

**Required remediation**

Create a staging environment using production-shaped domains and sandbox providers. Execute and record:

- Customer registration, verification, login, refresh, logout, 2FA, and password reset
- Image and PDF upload, malware scan, private retrieval, and deletion
- PayHere create, cancel, success, invalid signature, duplicate webhook, and refund/reconciliation
- Email and SMS delivery, bounce/failure behavior, and opt-out
- Courier create/cancel/tracking webhook
- Turnstile success/failure/timeout
- Web and native push delivery
- Redis outage and recovery
- Scheduled backup, integrity verification, and isolated restore
- MongoDB transaction behavior on the real replica set

**Done when**

A signed staging runbook contains timestamps, provider IDs, expected results, rollback instructions, and no unresolved P0/P1 failures.

### P0-PRIV-001: Customer privacy lifecycle is incomplete

**Evidence**

No customer-facing account deletion, anonymization, consent ledger, retention execution, or self-service personal-data export workflow was found. Admin CSV exports exist, and backup retention exists, but these do not provide a complete data-subject lifecycle.

**Impact**

The system stores identity, address, order, chat, complaint, prescription, and potentially health-related data. Missing retention and deletion rules create legal, security, and operational exposure.

**Required remediation**

Obtain jurisdiction-specific legal review, then implement:

- Versioned consent records and policy acceptance timestamps
- Data inventory and retention schedule by collection/object type
- Customer data export request workflow
- Account deletion/anonymization workflow with order/audit exceptions defined
- Prescription and chat retention rules
- Backup expiration behavior that matches policy
- Admin request queue, approvals, evidence, and audit trail
- Privacy incident and breach-response procedure

**Done when**

Each data class has an owner, purpose, retention period, deletion/anonymization behavior, and tested customer/admin workflow. Do not claim GDPR, HIPAA, or local regulatory compliance without legal validation.

### P0-SEO-001: Production SEO can publish a placeholder domain

**Evidence**

- apps/store/scripts/generate-sitemap.mjs:7 falls back to https://your-store.vercel.app.
- The generated sitemap currently contains the placeholder domain.
- VITE_SITE_URL is documented but not enforced by the Vercel config.

**Impact**

A production build without VITE_SITE_URL can emit incorrect canonical, robots, sitemap, and social URLs, fragmenting indexing and trust.

**Required remediation**

- Make VITE_SITE_URL mandatory in Vercel/production builds.
- Fail the build when it is missing, localhost, or the placeholder host.
- Verify sitemap.xml, robots.txt, canonical URL, Open Graph URL, and structured data against the final domain.
- Submit the final sitemap only after verification.

**Done when**

A production build cannot succeed with a placeholder or local site URL.

## 8.2 P1 high-priority findings

### P1-API-001: Generic CRUD writes rely on a denylist

**Evidence**

- api/src/controllers/crudController.js:8-19 blocks a small global field list.
- api/src/controllers/crudController.js:78 and 97-111 pass the remaining request body to Mongoose create/update operations.
- Resource-specific blockedFields reduce current exposure but do not protect future schema fields automatically.

**Impact**

A newly added writable schema field can become mass-assignable through generic CRUD unless every caller remembers to block it.

**Recommendation**

Replace denylist-only mutation with strict per-resource Zod schemas or explicit create/update allowlists. Reject unknown keys and add privilege-escalation regression tests.

**Done when**

Every generic resource has separate strict create and update schemas, and unknown fields produce HTTP 400.

### P1-SCALE-001: CRM segmentation and notification fan-out are unbounded

**Evidence**

- api/src/controllers/crmController.js:24 loads all customers.
- Lines 25-47 aggregate all order statistics and construct one bulk-write array.
- Lines 58-74 load every segment recipient and use one Promise.all fan-out.

**Impact**

Memory, database pressure, and provider bursts grow with the entire customer base. A large segment can time out a request or overload email/SMS/push providers.

**Recommendation**

Use cursor-based batches, a durable queue, bounded concurrency, idempotency keys, retries with backoff, progress records, cancellation, and per-channel rate limits. Make recalculation asynchronous.

**Done when**

A large synthetic segment runs in bounded memory and can resume safely after worker failure.

### P1-SCALE-002: Scheduled stock and expiry reporting loads full result sets into memory

**Evidence**

- api/src/services/scheduledJobsService.js:35-38 loads all low-stock and expiring products.
- Lines 47-53 and 69-75 build complete CSV files and base64 attachments in memory.
- The maintenance job runs at startup and hourly.

**Impact**

Large catalogs create memory spikes, oversized email attachments, slow startup, and duplicate load across API replicas.

**Recommendation**

Use cursor/batch processing, cap emailed rows, store full reports in private object storage, send signed download links, and emit metrics for duration/count/failure.

**Done when**

The job has a documented memory ceiling and handles a catalog larger than expected production size without process instability.

### P1-OPS-001: Scheduled work runs inside every web API process

**Evidence**

- api/src/server.js:14 starts jobs in each non-test process.
- api/src/services/scheduledJobsService.js:15-23 registers node-cron schedules.
- Notification creation has a MongoDB claim, but runEncryptedCloudBackup has no equivalent distributed single-run lease.

**Impact**

Horizontal scaling can duplicate scans and backups. Web deployments can restart during jobs, and long-running work competes with request traffic.

**Recommendation**

Move cron work to one Railway cron/worker service or implement distributed leases for every job, including backup. Persist run state and expose job health/lag metrics.

**Done when**

Two API replicas can run concurrently while each scheduled task executes exactly once or safely idempotently.

### P1-PHARM-001: Inventory is not modeled as true medicine batches/lots

**Evidence**

Product and BranchInventory expose one expiryDate, while admin copy claims batches. No dedicated lot/batch, supplier lot, received quantity, recall state, FEFO allocation, or batch trace workflow was found.

**Impact**

A pharmacy may hold multiple lots of the same product with different expiries. Product-level expiry cannot reliably support recalls, FEFO picking, wastage, or supplier traceability.

**Recommendation**

Add an InventoryBatch/Lot model with batch number, product, branch, supplier, received date, expiry, quantity, reserved quantity, storage condition, recall state, and movements. Allocate orders FEFO and retain a trace from purchase order to fulfillment.

**Done when**

The system can identify every customer/order affected by a recalled lot and prevent recalled/expired stock from allocation.

### P1-PHARM-002: Medicine regulation is represented mainly by one prescription boolean

**Evidence**

Product has isPrescriptionRequired and order workflows correctly route those items to review. No structured controlled-drug schedule/classification or jurisdiction-specific sale rule model was found.

**Impact**

Different medicine classes can require different identity, quantity, refill, record, storage, or delivery restrictions.

**Recommendation**

After pharmacist/legal review, add configurable medicine classification, restricted fulfillment rules, override reason, pharmacist identity, immutable decision history, and controlled-item reporting. Never implement automatic diagnosis, dose advice, or substitutions.

**Done when**

Rules are approved by the operating pharmacy and enforced server-side with audit tests.

### P1-OBS-001: Observability is not production-grade

**Evidence**

About 50 console log/warn/error or Morgan call sites exist. No request/correlation ID, structured JSON logger, centralized exception tracking, OpenTelemetry trace, SLO, or alert configuration was found.

**Impact**

Failures spanning Vercel, Railway, MongoDB, Cloudinary, payment, email, and mobile cannot be reconstructed reliably. Logs may include operational identifiers without a documented redaction policy.

**Recommendation**

Add request IDs, structured redacted logs, error tracking, provider latency/error metrics, job lag, queue depth, login/payment/upload security alerts, and dashboards with retention/access controls.

**Done when**

One checkout can be traced across frontend request, API, database, payment webhook, notification, and audit record without exposing secrets or prescription content.

### P1-QA-001: Lint and type safety are mostly build aliases

**Evidence**

- Store and admin lint scripts run Vite production builds.
- API lint/build only runs node --check on src/server.js.
- No ESLint ruleset or full-project typecheck exists.

**Impact**

Builds do not catch many unsafe effects, stale dependencies, accessibility patterns, accidental globals, unreachable code, or API contract drift.

**Recommendation**

Add ESLint for React/Node, accessibility rules, import checks, formatting enforcement, and either TypeScript or JSDoc/checkJs for critical services. Make CI run actual lint and full syntax/type checks.

**Done when**

All source files are checked and CI fails on a deliberate lint/type violation.

### P1-QA-002: Automated frontend coverage is shallow

**Evidence**

The repaired Playwright suite now has six honest smoke cases. API coverage is much stronger, but there are no store/admin unit or component tests and no mobile tests. The 144-case crawler is an audit harness under an ignored temp directory, not CI.

**Impact**

Complex checkout, auth, prescription, admin mutations, and provider-state regressions can compile and escape smoke checks.

**Recommendation**

Promote a maintainable route crawler into tests, add component tests for critical forms, and add end-to-end journeys for login/refresh, search/cart/checkout, prescription review, payment webhook idempotency, order transitions, admin RBAC, and mobile API behavior.

**Done when**

Critical workflows have positive, negative, permission, empty, loading, and provider-failure cases in CI.

### P1-DEPLOY-001: API Docker installs are not lockfile-reproducible

**Evidence**

- Railway builds with source path api.
- api/package-lock.json does not exist.
- api/Dockerfile:12 runs npm install --omit=dev when no lockfile is present.

**Impact**

The same commit can resolve different dependency versions on different build dates, undermining audit reproducibility and rollback confidence.

**Recommendation**

Use the monorepo root as Docker build context with npm ci for the API workspace, or generate and maintain a valid standalone API lockfile. Pin the runtime image digest and add image scanning/SBOM generation.

**Done when**

Docker build uses npm ci against a committed lockfile and produces repeatable dependency versions.

### P1-WEBSEC-001: Static frontend deployments lack explicit security headers

**Evidence**

The Vercel files provide SPA rewrites and API env values only. API Helmet does not protect HTML, scripts, or assets served by Vercel.

**Impact**

Store/admin pages miss centrally enforced CSP, frame protection, referrer policy, permissions policy, and related browser controls unless configured outside this repository.

**Recommendation**

Add tested Vercel headers. Build CSP from actual Google, Turnstile, Cloudinary, payment, and API endpoints. Keep admin noindex and add frame-ancestors protection.

**Done when**

A staging header scan passes and all required integrations still work without unsafe broad allowances.

## 8.3 P2 important improvements

### P2-CODE-001: Large files and mixed responsibilities

Split large CSS by design tokens/layout/components/pages, and split large pages/controllers by domain workflow. Prioritize authController, customerRoutes, adminRoutes, productController, ProductDetails, Profile, ResourceTable, and mobile App.js. Refactor behind tests, not as one broad rewrite.

### P2-PERF-001: Image sizing and fallback optimization

The crawler found 18 cases using images without intrinsic width/height attributes. Add width/height or aspect-ratio ownership at reusable image components. Replace the roughly 610KB placeholder.jpg fallback with a tiny SVG/WebP and ensure Cloudinary responsive srcset/sizes are used consistently.

### P2-ADMIN-001: Settings and generic resource editing expose raw JSON

Delivery areas, opening hours, upload policy data, and some resources rely on JSON textareas. Replace these with structured repeaters, selects, constrained number controls, inline schema errors, previews, and confirmation for destructive changes.

### P2-MOBILE-001: Expo app is an unintegrated prototype

apps/mobile is outside root workspaces, has no committed lockfile, no unit/device tests, no CI, and no verified build. Its default localhost API is invalid on a physical device unless EXPO_PUBLIC_API_URL is set to a LAN/public endpoint.

Decide whether mobile is a supported product. If yes, create a dedicated workspace or documented standalone lockfile, split navigation/screens/services, add secure token and notification tests, configure EAS, and verify Android/iOS devices. If no, label it experimental so it cannot be mistaken for production scope.

### P2-TYPE-001: Frontend API contracts lack strong typing

Most frontend code is JS/JSX, with isolated TypeScript and any-based import-meta handling. Introduce generated/shared API DTOs or runtime schemas and type the highest-risk auth, checkout, order, upload, payment, and settings boundaries first.

### P2-PERF-002: No load or performance budgets

Add API load tests for product search, checkout, admin analytics, CRM, and scheduled jobs. Add Lighthouse/Web Vitals budgets for LCP, CLS, INP, JS, CSS, and image bytes on mobile. Record realistic slow-network and low-end-device baselines.

### P2-DR-001: Backup implementation exists, but recovery is not proven

Encrypted AES-GCM backup/restore code and retention controls are present. Run scheduled restore drills into an isolated database, validate counts/checksums/indexes, record RPO/RTO, and test key-loss/provider-outage procedures.

### P2-DATA-001: No explicit schema migration/version process

Indexes are managed, but a versioned data migration/rollback convention is not evident. Add idempotent migrations with checkpoints, dry-run output, backup prerequisite, and rollback notes for model changes.

### P2-DOC-001: Older reports contain stale claims

deep_analysis_report.md, codebase_audit_and_roadmap.md, DEEP_ANALYSIS_REPORT_2026.md, and docs/COMPLETION_AUDIT_TODO.md should be treated as historical. Add a short pointer to this dated report or archive stale files after stakeholder review.

### P2-CONTENT-001: Marketing and clinical claims require owner approval

Customer pages mention pharmacist matching, temperature-controlled handling, and healthcare privacy. Confirm every operational claim is true, measurable, and legally approved. Keep clinical education separated from individualized medical advice.

## 8.4 P3 polish opportunities

- Raise compact 34-40px controls toward a 44px touch target where density allows.
- Add tooltips to any unfamiliar icon-only admin actions.
- Replace remaining inline page styles with shared design tokens.
- Improve skeleton specificity so loading shapes match final tables/cards.
- Add visual regression baselines for light and dark themes.
- Add localized currency/date/phone formatting rather than scattered formatting calls.
- Add a consistent destructive-action confirmation and undo policy.
- Add print-friendly prescription, order, receipt, and audit layouts where operationally useful.


## 9. Security and safety controls already done well

The open findings should not hide the substantial controls already present:

### Authentication and sessions

- Passwords are hashed; plain-text password storage was not found.
- Access and refresh tokens are separated.
- Refresh tokens are stored hashed and rotated.
- Reuse detection and passwordChangedAt invalidation are implemented.
- Session count is bounded.
- Production secret length and required environment values are validated.
- Cookies use HttpOnly/Secure production behavior.
- Sensitive auth endpoints have rate limits.
- Optional 2FA/recovery code flows exist.
- Demo credentials are shown only in development or explicit demo mode.

### Authorization

- Admin routes require authentication and an admin-capable role.
- Sensitive admin actions use permission checks.
- API tests include customer denial from admin-only order transitions.
- Audit records are created for important administrative and system events.

### Input and API boundaries

- Zod strict schemas are used across important custom workflows.
- Search and pagination values are normalized and bounded.
- Mongo-sanitize and request limits are configured.
- Active-content navigation URLs are rejected.
- Stack traces/secrets are not intentionally returned to clients.
- CORS allowlists and state-changing origin guards protect cross-site cookie use.

### Uploads and private documents

- Upload purposes are allowlisted.
- Size, MIME, and magic-byte checks exist.
- Prescription documents are private.
- Private Cloudinary URLs are replaced with expiring API proxy links.
- Unknown upload purposes and malformed upload references are tested.
- The remaining critical gap is real PDF malware scanning.

### Payments and orders

- Payment webhook signatures use timing-safe verification.
- Paid/cancelled analytics boundaries are tested.
- Prescription-required items remain under review until staff action.
- Guest and customer checkout inputs are separated.
- Inventory reservation and branch stock synchronization have integration coverage.
- The corrected payment notify_url now matches the public mounted webhook route.

### Pharmacy safety

- The chatbot blocks diagnosis, dosage, treatment, interaction, and similar medical-advice requests and redirects to human review.
- Prescription requests create human pharmacist/admin review flows.
- Recurring medicine requests remain pending review by default.
- Prescription-required products are not automatically completed as ordinary sales.
- The remaining product-policy gaps are batch/recall traceability and configurable regulated-medicine classes.

## 10. Recommended feature backlog

These are evidence-based product recommendations, not claims that all are legally required in every jurisdiction.

### 10.1 Pharmacy operations

1. True batch/lot inventory, FEFO allocation, wastage, and recall traceability.
2. Barcode scanning for receiving, picking, stock counts, transfers, and returns.
3. Controlled/restricted medicine classification with pharmacist override records.
4. Product substitution requests that require explicit pharmacist and customer approval.
5. Adverse-event and medication-incident reporting with escalation.
6. Cold-chain requirement, handoff, and temperature evidence for sensitive items.
7. Purchase-order discrepancy workflow for damaged, short, or wrong deliveries.
8. Inter-branch transfer requests with in-transit and received states.
9. Return/refund workflow that respects medicine return restrictions.
10. Prescription review SLA timers, queue ownership, escalation, and handover notes.

### 10.2 Customer experience

1. Privacy center with consent history, data export, and deletion request.
2. Clear order-edit/cancel eligibility based on fulfillment state.
3. Payment retry and reconciliation status without duplicate orders.
4. Delivery proof, courier timeline, and failed-delivery recovery.
5. Notification preference center with channel-specific opt-in/out.
6. Accessibility preferences such as larger text/high contrast without breaking layouts.
7. Saved prescription recipient profiles without storing unnecessary clinical data.
8. Pharmacist-approved refill reminders, never automatic medicine recommendations.
9. Multilingual content and locale-aware currency/date/phone formatting.
10. Support SLA and escalation visibility for complaints and chats.

### 10.3 Admin and operations

1. Durable background-job dashboard with progress, retry, cancel, and failure reason.
2. Provider health dashboard for payment, email, SMS, Cloudinary, courier, cache, and push.
3. Security dashboard for login anomalies, upload rejection, permission denial, and webhook failures.
4. Structured settings editors with validation preview and change diff.
5. Saved report definitions and private report download links.
6. Approval workflow for high-risk settings, refunds, controlled items, and restores.
7. Data-retention job dashboard with legal hold support.
8. Audit-log integrity export and tamper-evidence strategy.
9. Release/version indicator and environment banner in non-production admin.
10. Staff shift/availability integration with queue assignment.

## 11. Prioritized implementation roadmap

### Phase 0: Production release gates

Target: before any real prescription/customer launch.

1. Replace the PDF scanner stub with quarantine and fail-closed malware scanning.
2. Enforce VITE_SITE_URL and final domain configuration.
3. Complete legal/privacy data lifecycle decisions and minimum workflows.
4. Run staging certification for every external provider.
5. Make API Docker installs lockfile-reproducible.
6. Add tested Vercel security headers.
7. Confirm production MongoDB is a replica set and run transaction tests.
8. Run a real encrypted backup and isolated restore drill.

Exit criteria:

- All P0 findings closed with tests and evidence.
- No placeholder domains or demo secrets.
- Provider runbook signed off.
- Backup restore and rollback proven.

### Phase 1: Reliability and security hardening

Target: first 1-2 engineering sprints.

1. Replace generic CRUD denylist writes with strict schemas.
2. Move CRM and scheduled work to bounded background jobs.
3. Add distributed job leases or a dedicated worker.
4. Add structured redacted observability and alerting.
5. Add real ESLint/type checks.
6. Expand Playwright to critical authenticated workflows.
7. Add dependency/image/SBOM checks to CI.
8. Add versioned data migrations.

Exit criteria:

- CI exercises critical workflows.
- Large CRM/catalog jobs run in bounded memory.
- Production incidents are traceable by request/job ID.
- Unknown write fields are rejected.

### Phase 2: Pharmacy-grade inventory and policy

Target: after pharmacist and legal requirements are approved.

1. Batch/lot inventory and FEFO.
2. Recall traceability.
3. Restricted medicine classifications.
4. Pharmacist decision/override history.
5. Cold-chain and delivery evidence.
6. Returns/refunds and stock disposition.
7. Incident/adverse-event workflow.

Exit criteria:

- Every dispensed item can be traced to stock lot where required.
- Restricted workflows are enforced server-side.
- Safety and compliance acceptance tests are approved by pharmacy owners.

### Phase 3: Maintainability and polish

1. Split large files by domain.
2. Replace JSON settings editors.
3. Add image intrinsic sizing and lighter fallbacks.
4. Add performance budgets and visual regression.
5. Decide mobile support status and integrate accordingly.
6. Localize formatting/content.
7. Archive stale audits and maintain one living release checklist.

## 12. Production launch checklist

### Configuration and secrets

- [ ] Final STORE_CLIENT_URL, ADMIN_CLIENT_URL, API_PUBLIC_URL, and VITE_SITE_URL
- [ ] Strong unique JWT, refresh, cookie, encryption, provider, and database secrets
- [ ] No secrets committed or exposed through Vite variables
- [ ] Demo-credential display disabled
- [ ] CORS origins exactly match final HTTPS origins
- [ ] Cookie SameSite/Secure behavior tested across Vercel and Railway domains
- [ ] Provider webhook URLs use final HTTPS API domain

### Data and security

- [ ] PDF malware scanning live and fail-closed
- [ ] Production MongoDB replica set and indexes verified
- [ ] Restore drill completed
- [ ] Data retention/deletion/consent policy implemented
- [ ] Admin roles reviewed for least privilege
- [ ] Static frontend security headers verified
- [ ] Rate limits and abuse controls tested behind production proxy
- [ ] Audit-log access and retention approved

### Integrations

- [ ] Cloudinary private upload/retrieval/delete
- [ ] Resend success, bounce, suppression, and failure
- [ ] PayHere success/cancel/failure/duplicate/signature/reconciliation
- [ ] SMS/OTP delivery and abuse controls
- [ ] Courier create/cancel/tracking/failure
- [ ] Turnstile success/failure
- [ ] Web push and FCM
- [ ] Redis outage/recovery
- [ ] Backup upload/delete/restore

### Quality and operations

- [ ] npm test passes
- [ ] npm run build passes
- [ ] npm run test:e2e passes on clean CI
- [ ] Real lint/typecheck passes
- [ ] Dependency and container scans pass
- [ ] Mobile Lighthouse/Web Vitals budget passes
- [ ] Monitoring dashboards and alerts tested
- [ ] Incident, rollback, and provider-outage runbooks approved
- [ ] Legal and pharmacist review of customer-facing claims completed

## 13. Verification record

### 13.1 Commands and results

| Verification | Result |
|---|---|
| npm test | PASS: 43 tests, 8 suites, 0 failures |
| npm run build | PASS: API, store, and admin |
| npm run test:e2e -- --reporter=line | PASS: 6/6 desktop and mobile tests |
| Expo App.js esbuild syntax bundle | PASS |
| Production npm audit before remediation | 11 advisories: 6 high, 2 moderate, 3 low |
| npm audit fix and final production audit | PASS: 0 known production vulnerabilities |
| Authenticated visual crawler | PASS: 144 cases |
| git diff --check | PASS |
| Local listeners | API 5000, store 5173, admin 5174 |

### 13.2 Final browser telemetry

- Navigation errors: 0
- Unexpected auth redirects: 0
- Console errors: 0
- Unhandled page errors: 0
- Failed requests: 0
- HTTP error responses: 0
- Horizontal overflow: 0
- Broken images: 0
- Unlabeled controls: 0
- Duplicate IDs: 0

### 13.3 Local development endpoints

- Store: http://localhost:5173
- Admin: http://localhost:5174
- API health: http://localhost:5000/api/health

Development seed credentials:

- Super admin: admin@pharmacy.test / Admin@12345
- Pharmacist/staff: pharmacist@pharmacy.test / Staff@12345
- Customer: customer@pharmacy.test / Customer@12345

These credentials are development-only and must never be deployed as real accounts.

## 14. Release decision

**Decision for local portfolio/demo:** GO.

**Decision for production with real customers/prescriptions:** NO-GO until all P0 items are closed.

The codebase has a strong functional foundation and unusually broad feature coverage. The most important next move is not adding more visible pages. It is closing the trust boundary around uploaded prescriptions, real providers, privacy lifecycle, repeatable deployment, and pharmacy-grade inventory traceability.

## 15. Master AI implementation prompt

Use the following prompt for a future coding agent:

> You are the senior engineering owner of the Premium Pharmacy Web Platform in D:/Projects/D&D Pharmacy.
>
> Read AGENTS.md and docs/FULL_PROJECT_DEEP_AUDIT_2026-07-16.md first. Treat the dated audit as the current source of truth when older reports conflict.
>
> Objective: close the audit findings in priority order while preserving every working store, admin, API, and pharmacy-safety feature.
>
> Execution rules:
>
> 1. Start with P0 findings. Do not work on decorative features while a P0 remains open unless blocked by credentials or an explicit product/legal decision.
> 2. Inspect existing patterns before editing. Keep changes scoped and preserve user work.
> 3. Never provide diagnosis, dosage advice, automatic medicine recommendations, or automatic prescription approval.
> 4. Enforce authorization and validation on the API, not only in React.
> 5. For uploads, implement quarantine and fail-closed malware scanning. Never mark the scanner complete with a stub or mock in production code.
> 6. For generic CRUD, use strict per-resource create/update schemas and reject unknown keys.
> 7. For CRM and scheduled work, use bounded batches, durable state, idempotency, retries, and distributed single-run behavior.
> 8. For pharmacy inventory, model true batches/lots, FEFO allocation, recalls, and immutable stock movement history before claiming pharmacy-grade traceability.
> 9. Do not claim compliance. Implement evidence and request pharmacist/legal approval where required.
> 10. Keep store and admin responsive at 390 x 844 and 1440 x 900. No overflow, overlap, broken images, unlabeled controls, or raw browser-styled controls.
> 11. Add focused regression tests for every behavior change. Do not swallow test or browser failures.
> 12. Run npm test, npm run build, npm run test:e2e, dependency checks, and route-level browser verification before completion.
> 13. Verify loading, empty, error, success, permission-denied, and provider-failure states.
> 14. Update this audit or a dated successor with exact files, tests, remaining risks, and acceptance evidence.
>
> Begin by reporting the selected finding ID, evidence, implementation plan, and acceptance tests. Then implement it end to end. Stop only for a real external blocker, and name exactly what credential, infrastructure, pharmacist decision, or legal decision is required.

## 16. Maintenance note

Re-run this audit after any major auth, payment, upload, prescription, inventory, provider, deployment, or data-model change. A report is useful only while its verification evidence remains current.

# Premium Pharmacy Completion Audit

> [!WARNING]
> **DEPRECATED:** This document is outdated. Please refer to [FULL_PROJECT_DEEP_AUDIT_2026-07-16.md](file:///D:/Projects/D&D%20Pharmacy/docs/FULL_PROJECT_DEEP_AUDIT_2026-07-16.md) for the active, comprehensive source of truth regarding the platform audit and security hardening roadmap.

Updated: 2026-06-06

This is the living run-to-completion checklist for the customer store, admin dashboard, API, database, Docker runtime, and deployment preparation. Items marked `DONE` have code and local evidence. Items marked `VERIFY` are implemented but still need an isolated end-to-end pass. Items marked `TODO` still need code. Items marked `EXTERNAL` require a production account, credential, or business decision after the local adapter is complete.

## Runtime And Visual Baseline

- [x] `DONE` Store production/static smoke verified on temporary `http://localhost:5196` with API `http://localhost:5051/api`.
- [x] `DONE` Admin production/static smoke verified on temporary `http://localhost:5197` with API `http://localhost:5051/api`.
- [~] `VERIFY` Dockerfile exists and `docker compose config` passes. Container runtime verification is blocked by Windows Docker config/daemon permissions (`C:\Users\nisal\.docker\config.json` and the Docker engine pipe). Rerun API health checks once Docker Desktop access works.
- [x] `DONE` Workspace production builds pass for Store, Admin, and API.
- [x] `DONE` API automated test suite passes: 40 tests across 8 suites.
- [x] `DONE` Customer desktop/mobile key route visual pass completed with screenshots under `.tmp-smoke`.
- [x] `DONE` Admin login/dashboard visual pass completed with screenshots under `.tmp-smoke`.
- [x] `DONE` Direct API smoke passed 14 key public/customer/admin routes including dashboard, branches, branch inventory, subscriptions, CRM segment recalculation, upload policy, inventory analytics, customer profile, and notifications.
- [x] `DONE` Isolated Store route sweep passes for 14 public desktop routes, 11 authenticated desktop routes, and mobile key routes. Screenshots and report are under `.codex-logs/fresh-route-sweep-2026-06-02`.
- [x] `DONE` Isolated Admin route sweep passes for all 43 desktop routes and mobile key routes. Screenshots and report are under `.codex-logs/fresh-route-sweep-2026-06-02`.
- [x] `DONE` 2026-06-03 route sweep rerun covered 81 Store/Admin desktop/mobile routes with zero horizontal overflow, zero navigation errors, and zero page exceptions. Remaining report noise is restricted to sandbox-blocked external resources and navigation-time aborted SSE/content requests.
- [x] `DONE` 2026-06-03 final verification rerun passed Store build, Admin build, API build/check, root lint, API test suite, `git diff --check`, and the 81-route Store/Admin sweep.
- [x] `DONE` 2026-06-05 Contact support preview passed with in-memory API plus Store/Admin browser check: `/contact` rendered on desktop/mobile with zero horizontal overflow, submitted a public support ticket through the UI, created an Admin `ComplaintReturn` notification, and verified Admin complaint list/detail display for guest/public tickets with screenshots/report under `.codex-logs/contact-preview-2026-06-05`.
- [x] `DONE` 2026-06-05 Store/Admin API wrapper connection pass: bodyless frontend requests no longer send `Content-Type: application/json`, reducing avoidable cross-origin preflight work between the Vercel apps and Railway API. Verified with `npm run lint` plus `npm run build --workspace @pharmacy/api`.
- [x] `DONE` 2026-06-05 full Store/Admin route sweep rerun covered 81 desktop/mobile public, customer, and admin routes with zero navigation errors, zero page exceptions, zero horizontal overflow, and zero unexpected local API failures. Remaining request noise was limited to expected notification-stream aborts during route teardown plus sandbox-blocked external fonts/images.
- [x] `DONE` 2026-06-05 external fallback asset hardening pass removed Google Fonts from Store/Admin HTML, replaced Unsplash demo/seed fallbacks with same-origin assets, added Admin product placeholders and a Store pharmacist avatar, and restored readable Store home hero composition with local assets. Rerun route sweep covered 81 routes with zero console errors, zero external request failures, zero unexpected local API failures, zero navigation/page errors, and zero horizontal overflow; fresh hero screenshot/report is under `.codex-logs/hero-local-asset-check-2026-06-05`.
- [x] `DONE` 2026-06-06 Store PWA cache hardening pass bumped the service-worker cache to `premium-pharmacy-store-v3` and precaches the local hero, placeholder, and pharmacist-avatar assets. Verified with Store build, root lint/check, and the offline mobile `/shop` rehearsal; report and screenshot are under `.codex-logs/pwa-offline-check-2026-06-02`.
- [x] `DONE` 2026-06-06 provider-adapter reconciliation verified local courier and encrypted-backup code paths: courier dispatch/refresh endpoints are admin-permission protected and fail closed until configured; courier provider snapshots map to order tracking without leaking API keys; backup history/run/restore routes are RBAC protected with explicit restore confirmation; scheduled 02:00 backup is enabled only when `BACKUP_PROVIDER` is configured; Docker pins `mongodump`/`mongorestore`. Focused adapter and integration tests passed.
- [x] `DONE` 2026-06-06 Redis cache adapter pass added optional `REDIS_URL` support for public/catalogue and Admin analytics cache middleware using standard Redis commands with safe in-memory fallback, key-prefix isolation, TTL storage, and pattern invalidation. Verified with a fake Redis regression, full API tests, root lint/check, and the 81-route Store/Admin sweep; the only request noise remains expected Store/Admin notification-stream aborts during route teardown.
- [x] `DONE` Focused product-bundle visual check passed: Store FBT panel screenshot, Add All cart assertion, Admin curated companion-product editor screenshot, and local mobile Turnstile config check are under `.codex-logs/fbt-visual-check-2026-06-02`.
- [~] `VERIFY` Expo mobile source parses successfully with JSX, and the code is wired to the same API. Local native dependency install/export is blocked in this sandbox because npm registry requests for Expo packages return `EACCES`; rerun `npm install --workspace @pharmacy/mobile` and Expo/EAS verification from a network-enabled environment.
- [x] `DONE` Added targeted regression tests for sellable variants, public variant sanitization, chat upload policy, PO partial receiving validation, variant checkout payloads, branch-aware listing/reorder, category reorder integrity, complaint status guards, review rating recalculation, private asset proxying, guest upload claims, optional Redis cache fallback, and chatbot medical-safety mixed-intent escalation.
- [~] `VERIFY` `npm audit` could not complete because the registry/security advisory request and Windows npm cache logging were blocked in this environment.
- [~] `VERIFY` 2026-06-03 re-probe confirmed the same external blockers: Docker build still cannot access `C:\Users\nisal\.docker\config.json` / buildx instances, Expo dependency install still cannot finish inside the sandbox, and `npm audit` still cannot reach the registry advisory endpoint.

## User-Requested UX Corrections

- [x] `DONE` Home trust badges are compact, horizontal, responsive, and aligned near the hero top-right area.
- [x] `DONE` Home prescription upload action docks smoothly on desktop and does not duplicate the lower hero action.
- [x] `DONE` Store navbar actions remain on one horizontal line where viewport space allows it.
- [x] `DONE` Mobile logo/header alignment and responsive hero sizing were refined.
- [x] `DONE` Login page actions use distinct visual treatments.
- [x] `DONE` Google login is placed below the main sign-in action.
- [x] `DONE` Footer uses the available width and a reduced vertical footprint.
- [x] `DONE` Floating chatbot supports direct WhatsApp and phone contact actions.
- [x] `DONE` Customer profile is split into overview, orders, saved items, settings, and support sections.
- [x] `DONE` Admin navigation is grouped into operational sections instead of a flat oversized list.
- [x] `DONE` Shop desktop filters render as a left sidebar and mobile filters render as a bottom-sheet drawer.
- [x] `DONE` Store SSE and invoice fallback URLs use the Docker API port `5001`.
- [x] `DONE` Docker Compose explicitly sets browser-reachable `API_PUBLIC_URL` and `INVOICE_VERIFY_BASE_URL` on port `5001` for private media proxy and invoice links.
- [x] `DONE` Store/Admin shared API clients avoid JSON request headers on bodyless requests, keeping public listings, filters, analytics reads, and admin tables lighter across frontend/backend origins.
- [x] `DONE` Store/Admin verification baselines no longer depend on Google Fonts or Unsplash demo fallbacks; local placeholder/avatar assets keep browser previews deterministic and reduce mobile third-party request weight.

## Non-Numbered Roadmap Opportunities

- [x] `DONE` Home category quick-jump chips are present and link directly into Shop filters.
- [x] `DONE` Home hero shows store open/closed status from settings.
- [x] `DONE` Product cards include desktop quick-add controls.
- [x] `DONE` Shop supports tag/need filtering, total result count, and URL-shareable search/category/brand/tag/price/availability/offer/sort/view filter state.
- [x] `DONE` Product detail brand and tag chips link into exact Shop filters.
- [x] `DONE` Product cards show a lightweight New badge for products created within the last 30 days.
- [x] `DONE` Personalized Home product rail uses authenticated recent order items as a Buy Again section without affecting guests.
- [x] `DONE` Sensitive/restricted/prescription product cart additions require a customer acknowledgement and never provide medical advice.
- [x] `DONE` Shop saved search presets persist locally, can be reapplied, and can be removed from the filter panel.
- [x] `DONE` Cart includes coupon validation/removal and delivery preview before Checkout.
- [x] `DONE` Cart includes a product suggestion rail for cross-sell recovery.
- [x] `DONE` Customer order-edit request flow is wired for pre-dispatch orders, records pending requests on the order, and surfaces edit-request status in Admin order tables.
- [ ] `EXTERNAL` Add digital wallet provider support after choosing supported local payment rails.
- [x] `DONE` Prescription history supports repeat/refill draft handoff into a new upload and local 30-day refill reminders while still requiring pharmacist/admin review.
- [ ] `EXTERNAL` Add live courier map and precise delivery ETA once courier provider tracking payloads are known.
- [x] `DONE` Post-chat rating is available after resolved/closed support conversations and visible in Admin chat details.
- [x] `DONE` Notifications include unread/type filters, mark-all-read, promotional preferences, and sound/vibration toggles.
- [x] `DONE` Health Tips include tag/category-style filters and reading-time display.
- [x] `DONE` Wishlist supports share/copy behavior and notify-me stock alerts for out-of-stock saved products.
- [x] `DONE` Address book includes map-link storage plus Google Maps query assist/open-location actions without adding a heavy map dependency.
- [x] `DONE` Customer reviews can be edited back to Pending moderation or withdrawn with a soft-delete status; product ratings recalculate after both actions.
- [x] `DONE` Complaint/return reports support private image attachments and show submitted attachment links in the customer history.
- [x] `DONE` Product Q&A helpful voting is backed by per-user voter tracking and rendered on product detail pages.
- [ ] `EXTERNAL` Add phone OTP login after choosing SMS/OTP provider policy and costs.
- [x] `DONE` Static About/Contact/Privacy/Terms are CMS-driven through content blocks, FAQ content is managed through the FAQ collection, and the public Contact form posts through a rate-limited Turnstile-ready `/api/contact` route into the Admin complaints/notifications workflow.
- [x] `DONE` Admin dashboard now includes urgent alerts, pending-order queue, live activity feed, monthly revenue target tracking, 30-second refresh, and SSE notification-triggered refresh.
- [x] `DONE` Analytics pages include CSV export and comparison-period controls for the available analytics endpoints.
- [x] `DONE` Admin Product Management includes a duplicate action that creates a copied product with fresh SKU/slug values.
- [x] `DONE` Order admin tables support bulk status update and packing-slip print from selected orders.
- [x] `DONE` Prescription review supports expiry validation, doctor-verification notes/status, expiry fields, and batch status updates.
- [x] `DONE` Customer admin supports CSV import and export through the Admin users workflow.
- [x] `DONE` Admin coupon form can generate readable uppercase promo codes from the current discount type/value.
- [x] `DONE` Tasks support recurrence metadata and automatically create the next occurrence when a recurring task is completed.
- [x] `DONE` Consultation admin includes list/calendar modes with datetime-preserving scheduling.
- [x] `DONE` Notification templates include variable preview inputs and an audited saved-template preview-send endpoint using the Resend email service.
- [x] `DONE` Audit logs can be exported as CSV through the Admin Audit Logs page and `/api/admin/exports/audit-logs`.
- [ ] `EXTERNAL` Add live payment gateway test once production/staging gateway credentials exist.
- [~] `EXTERNAL` Add Redis cache adapter after selecting the managed Redis provider. Local optional Redis protocol support is wired and tested behind `REDIS_URL`; production still needs a managed Redis endpoint.

## Roadmap Phase 1: Core UX

- [x] `DONE` 1. Product quantity selector.
- [x] `DONE` 2. Shop min/max price controls and range inputs.
- [x] `DONE` 3. Shop brand filter.
- [x] `DONE` 4. Profile avatar upload through Cloudinary upload records.
- [x] `DONE` 5. Profile password change form and API.
- [x] `DONE` 6. Order reorder action respects the customer's selected branch stock and caps restored cart quantities to branch availability.
- [x] `DONE` 7. Eligible customer order cancellation with status guard.
- [x] `DONE` 8. Notification mark-all-read.
- [x] `DONE` 9. Shop grid/list toggle.
- [x] `DONE` 10. Product JSON-LD structured data.
- [x] `DONE` 11. Prescription doctor and reference fields.
- [x] `DONE` 12. Verified-purchase badge support.

## Roadmap Phase 2: Conversion

- [ ] `EXTERNAL` 13. Select Stripe or PayHere and connect production hosted checkout credentials. The local payment session/webhook adapter exists and never stores raw card details.
- [x] `DONE` 14. Flash sale/countdown CMS support on Store.
- [x] `DONE` 15. Frequently Bought Together uses explicit Admin-curated product links with duplicate/self/missing-product guards, branch-aware public availability, pack-aware cart snapshots, and one-click Add All.
- [x] `DONE` 16. Delivery time slot selection stored on order.
- [x] `DONE` 17. Guest checkout and email/order-number lookup.
- [x] `DONE` 18. Cart save-for-later action.
- [x] `DONE` 19. Navbar mini-cart drawer.
- [x] `DONE` 20. Loyalty history is available in Profile saved-items section and backed by API.
- [x] `DONE` 21. Referral code generation and first completed order reward.
- [x] `DONE` 22. Product packs/variants are explicit sellable SKUs with admin controls, cart snapshots, checkout validation, and variant-aware stock movements.

## Roadmap Phase 3: Communication

- [x] `DONE` 23. Socket.io bidirectional chat transport, authenticated room join, typing state, and read refresh are wired while preserving REST polling fallback.
- [x] `DONE` 24. SMS adapter exists for Twilio and remains disabled until configured.
- [x] `DONE` 25. Resend email notification service is wired.
- [x] `DONE` 26. SSE notification updates are wired for Store and Admin, and Admin dashboard metrics refresh on notification events plus a lightweight 30-second interval.
- [x] `DONE` Audience notification read state is stored per user, so one customer or staff member reading a shared notification does not clear unread state for everyone else.
- [x] `DONE` 27. New support chats auto-route to an on-duty Chat/All staff shift when available, with Admin fallback notification.
- [x] `DONE` 28. Admin canned-response resource exists.
- [x] `DONE` 29. Chat attachment uploads are owner-validated, private-purpose assets and render inline for customer and Admin chat views.

## Roadmap Phase 4: Admin Power Tools

- [x] `DONE` 30. Scheduled maintenance uses explicit `node-cron` schedules, atomic database-backed once-per-day claims across service replicas, execution audit records, configured Admin email delivery, and paid-revenue summaries that exclude cancelled orders.
- [x] `DONE` 31. Purchase-order receiving uses guarded per-item stock increments with compensating rollback, records stock movement, invalidates catalogue caches, and is exposed as an Admin action. Production replica-set deployments additionally wrap the receive workflow in a MongoDB transaction.
- [x] `DONE` 32. Bulk product CSV import supports file selection, quote-aware preview, explicit import, and bulk price update.
- [x] `DONE` 33. Inventory analytics includes dead stock, slow-moving items, overstock alerts, expiring stock, and product turnover rate.
- [x] `DONE` 34. Prescription analytics includes approval rate, average first-review time, rejection-reason breakdown, timeline activity, and doctor/clinic references.
- [x] `DONE` 35. Coupon analytics.
- [x] `DONE` 36. Barcode/SKU/slug lookup API and Admin USB/manual camera-assisted inventory scanner are wired.
- [x] `DONE` 37. Category reorder API and Admin drag-and-drop controls are wired while preserving up/down keyboard-friendly controls.
- [x] `DONE` 38. Staff-shift resource is connected to on-duty support assignment.

## Roadmap Phase 5: Business Growth

- [x] `DONE` 39. Expo mobile app package contains a usable customer flow: public catalogue, product details, pack-aware cart, guest/account pickup checkout, secure bearer sign-in, private order history, pharmacist-reviewed prescription upload, Android FCM opt-in, and a Cloudflare Turnstile WebView challenge for production login/prescription submission. The API adds bounded native push token registration and a fail-closed FCM HTTP v1 adapter.
- [x] `DONE` 40. Customer CRM segments and targeted notification filters are wired through Admin CRM recalculation and notification targeting.
- [x] `DONE` 41. Multi-branch stock, staff, and delivery-zone architecture is represented by branch, branch-inventory, staff-shift, checkout branch, selected-branch profile, branch-aware Store listing/detail availability, and branch-aware reorder flows. Checkout and reorder use the active default branch when a caller omits a branch. Production branch-allocation edits serialize through a shared product lock so concurrent admin edits cannot over-allocate global stock.
- [x] `DONE` 42. Subscription medicine request workflow exists with customer submission and pharmacist/admin review status. Pack IDs require a selected product, and selected pack-based products require an explicit valid pack.
- [x] `DONE` 43. Review photo upload and moderation are wired with private upload records and admin review moderation.
- [x] `DONE` 44. Optional health profile for pharmacist context.
- [x] `DONE` 45. OCR-assisted prescription review queue foundation exists and keeps OCR output pharmacist-review-only. OCR output never auto-dispenses.
- [~] `EXTERNAL` 46. Generic courier REST dispatch/live-tracking adapter, order snapshot/timeline, Admin dispatch/refresh controls, customer tracking visibility, and fail-closed configuration are wired and locally tested. Choose PickMe/Lalamove contract details and connect production credentials.
- [~] `EXTERNAL` 47. Scheduled/manual `mongodump` AES-256-GCM backup, presigned S3/B2-compatible upload/delete/download adapter, retention cleanup, BackupRun history, guarded Admin restore, pinned Docker Database Tools, and fail-closed configuration are wired and locally tested. Choose bucket/presign broker and connect production credentials.
- [x] `DONE` 48. PWA manifest and service worker pass a production-like browser rehearsal: service-worker control confirmed, `premium-pharmacy-store-v3` and catalogue caches created, local core visual assets are precached, and offline `/shop` reload rendered six cached product cards. Evidence is under `.codex-logs/pwa-offline-check-2026-06-02`.

## Security And Deployment

- [x] `DONE` Add TOTP 2FA enrollment, confirmation, recovery-code, and login challenge flow.
- [x] `DONE` Add checkout email-verification gate with resend action.
- [x] `DONE` Add Cloudflare Turnstile adapter to public abuse-sensitive forms, including login/register, forgot password, prescription upload, chatbot, and public Contact support tickets.
- [x] `DONE` Add failed-login lockout fields and exponential backoff.
- [x] `DONE` Password hashing, JWT/httpOnly cookie sessions, refresh-token rotation, RBAC, route authorization, Mongo sanitization, upload validation, rate limits, and admin audit logs exist.
- [x] `DONE` Logout invalidates the matching database refresh-token hash even when the short-lived access cookie has already expired.
- [x] `DONE` Private prescription, receipt, complaint, chat, and review media responses use expiring signed API proxy links; raw Cloudinary private delivery links are not returned to browser consumers.
- [x] `DONE` Guest prescription uploads use short-lived one-time server-issued capability tokens stored as hashes before a prescription can claim the upload.
- [x] `DONE` Customer Cloudinary uploads use a purpose allowlist so staff-only catalogue, banner, blog, category, and store-logo upload purposes cannot be abused by customer accounts.
- [x] `DONE` Production env guard rejects missing refresh/cookie secrets, public API URL, invoice verification URL, and partial payment-gateway key configuration.
- [x] `DONE` Chatbot mixed-intent medical questions remain blocked even when they include product price or stock language.
- [x] `DONE` Medical follow-up messages inside an existing support conversation append the automatic safety reminder and generate an Admin escalation notification for human pharmacist review.
- [x] `DONE` Payment lifecycle guards reject receipt submissions and hosted sessions for terminal orders, reject approval of cancelled bank-transfer orders, keep paid webhook callbacks idempotent, and prevent late failure callbacks from downgrading a paid order.
- [x] `DONE` Direct stock adjustments use a strict bounded payload schema. OCR-assist updates reject empty payloads and preserve omitted extracted text and suggestions during partial pharmacist review edits.
- [x] `DONE` Delegated user managers cannot promote accounts, mint permissions, assign permission profiles, manage Super Admin targets, or deactivate their own account. The API preserves at least one active Super Admin.
- [x] `DONE` Custom permission-profile records are wired into runtime RBAC, active-session authorization, Admin user assignment controls, live revocation, and linked-profile delete guards.
- [x] `DONE` Public CMS and home-content responses project customer-facing fields only instead of exposing internal Admin actor references.
- [x] `DONE` Access-token signing and cookie expiry both use the validated `JWT_EXPIRES_IN` duration configuration.
- [x] `DONE` Dashboard, scheduled summaries, revenue analytics, and coupon-revenue analytics consistently exclude cancelled orders; revenue metrics count paid orders only.
- [x] `DONE` Production MongoDB indexes have a non-destructive `npm run indexes:create` provisioning command for unique, search, query, and TTL indexes while runtime `autoIndex` stays disabled. A temporary-database rehearsal created indexes for 40 model collections and verified scheduled-job TTL plus notification-read, wishlist, payment-receipt, and backup-run unique indexes.
- [x] `DONE` Local secret files are ignored by Git.
- [x] `DONE` Tracked env templates use placeholder-only secrets, and `.env.docker.example` documents Docker Compose variables while real `.env.docker` remains ignored.
- [x] `DONE` Production replica-set transaction coverage wraps checkout stock reservation, customer cancellation, admin order status transitions, coupon/loyalty/referral updates, cancellation restock, purchase-order receiving, product editor changes, direct stock adjustments, and branch-allocation edits. A local production-mode replica-set harness verified a forced rollback, a committed stock update, and serialized concurrent branch allocations.
- [ ] `EXTERNAL` Configure the production MongoDB provider as a replica set and rerun failure-injection smoke checks against staging before launch.
- [ ] `EXTERNAL` Rotate local live-looking credentials before production deployment.
- [ ] `EXTERNAL` Configure Railway/Vercel production origins, HTTPS, secret stores, Cloudinary, Resend, gateway, SMS, and backup credentials.
- [ ] `EXTERNAL` Install Expo native dependencies and run Android device/EAS verification after npm registry access is available; then connect Firebase `google-services.json`, `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, and `FCM_PRIVATE_KEY`.
- [ ] `EXTERNAL` Configure Cloudflare Turnstile `VITE_TURNSTILE_SITE_KEY` for Store/Admin and `TURNSTILE_SITE_KEY` plus `TURNSTILE_SECRET_KEY` for the API-hosted mobile WebView challenge, including Store, Admin, and Railway API hostnames in the widget allowlist.

## Completion Order

1. Rerun Docker API health verification after Windows Docker config/daemon permissions are available.
2. Rerun `npm audit` after registry/cache access is available.
3. Confirm the production MongoDB provider uses a replica set and rerun transaction failure-injection checks against staging.
4. Run `npm run indexes:create` against staging and production after database credentials are supplied.
5. Rerun Expo dependency install and native Android/EAS verification after registry access is available.
6. Finish external provider wiring after Stripe/PayHere, courier, backup storage, Railway, Vercel, Cloudinary, Resend, SMS, FCM, Turnstile frontend/backend keys, and production domain credentials are supplied.

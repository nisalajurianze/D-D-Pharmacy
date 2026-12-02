# D&D Pharmacy — Living Master Plan & Execution Tracker

## Completed Phases & Hardening Summary
- [x] Phase 1: Storefront Cart Drawer UX & Auto-Open System (`CartContext.jsx`, `Navbar.jsx`)
- [x] Phase 2: Storefront Instant Search & Autocomplete Upgrade (`SearchBox.jsx`)
- [x] Phase 3: Storefront Product Details Page Polish (`ProductDetails.jsx`)
- [x] Phase 4: Storefront Checkout Flow Polish (`Checkout.jsx`)
- [x] Phase 5: Admin Prescription Verification Workbench (`PrescriptionList.jsx`)
- [x] Phase 6: Admin Quality Sweep & Missing Imports Hardening (fixed `formatCurrency` across 6 admin pages)
- [x] Phase 7: PayHere Sri Lanka Native IPN Webhook Integration & MD5 Signature Verification
  - [x] Added native PayHere IPN support with MD5 signature validation (`merchant_id + order_id + amount + currency + status_code + hashed_secret`) in `orderPayment.js`
  - [x] Exempted webhook routes from CSRF origin checks in `security.js`
  - [x] Created `payhereWebhook.test.js` test suite (100% pass)
- [x] Phase 8: Socket.io Real-Time Authentication Hardening (`realtimeService.js`)
  - [x] Added bearer token fallback from `headers.authorization` and `socket.handshake.auth.token`
- [x] Phase 9: Infrastructure & Deployment Hardening
  - [x] Documented `CLAMD_HOST` and `CLAMD_PORT` in `api/.env.example`
  - [x] Improved ClamAV connection timeout and descriptive error message in `malwareScanService.js`
  - [x] Added MongoDB replica set (`--replSet rs0`) and ClamAV container to `docker-compose.yml`
- [x] Phase 10: Scalability & Background Jobs Hardening
  - [x] Added concurrency throttling (chunk of 15) for CRM notification fan-out in `crmController.js`
  - [x] Added automated 48-hour purge for orphaned unlinked `UploadAsset` records in `scheduledJobsService.js`
  - [x] Expanded Tesseract OCR in `ocrAssistService.js` to scan all uploaded pages with page delimiters and suppressed verbose progress logging
- [x] Phase 11: Storefront Multi-Page Prescription Upload (`PrescriptionUpload.jsx`)
  - [x] Upgraded drag-and-drop dropzone to multi-file upload (up to 5 pages)
  - [x] Added page badges (`Page 1`, `Page 2`, ...), thumbnail previews, individual file removal, and batch submission
- [x] Phase 12: Pharmacist One-Click "Convert Prescription to Order"
  - [x] Added "Create Order from Rx ↗" direct action button in Admin Clinical Workbench (`PrescriptionList.jsx`)
  - [x] Added automated pre-fill hook in `ManualOrderPage.jsx` (pre-populates patient details, address, and OCR-suggested medicines)
- [x] Phase 13: Full Platform Verification
  - [x] API test suite: 58/58 passed (13 suites, 0 failures)
  - [x] `@pharmacy/store` production build: PASS (2.6s)
  - [x] `@pharmacy/admin` production build: PASS (2.3s)
  - [x] `@pharmacy/api` syntax check: PASS
- [x] Phase 14: Storefront Missing Formatter Imports Sweep
  - [x] Fixed missing `formatCurrency` imports across `AddressBook.jsx`, `Cart.jsx`, `OrderDetails.jsx`, `OrderLookup.jsx`, `ProductDetails.jsx`, `Profile.jsx`, `Wishlist.jsx`
  - [x] Fixed missing `formatDate` in `PrescriptionHistory.jsx`
  - [x] Added `/orders/lookup` route alias in `App.jsx` to prevent route collision with `/orders/:id`
- [x] Phase 15: Storefront Clinical Specs & Patient Safety Enhancements
  - [x] Added tabbed Clinical Specifications to `ProductDetails.jsx` (Clinical Overview, Dosage & Usage, Storage Protocol, Safety & NMRA)
  - [x] Added low-stock urgency alert ("Only X units left") and Prescription Required (Rx) verification banner
- [x] Phase 16: Cart & Checkout Polish
  - [x] Added free delivery animated progress bar in `Cart.jsx` based on `settings.delivery.freeDeliveryAbove`
  - [x] Stabilized bank transfer reference code in `Checkout.jsx` using `useMemo`
- [x] Phase 17: Admin Workbench & Catalog Enhancements
  - [x] Added canvas view reset button and rotation degree indicator in `PrescriptionList.jsx`
  - [x] Added NMRA Medicine Classification dropdown in `ProductForm.jsx` (`OTC`, `Pharmacy-Only`, `Prescription`, `Controlled`) with auto Rx sync
- [x] Phase 18: End-to-End Headless Browser Verification (MS Edge)
  - [x] Storefront: 14/14 routes verified with **0 console errors** (including Product Details & Clinical Tabs)
  - [x] Admin: 9/9 workspaces verified with **0 console errors** (Dashboard, Prescriptions, Products, Categories, Orders, Inventory, Manual Orders, Analytics, Settings)


## Deep Audit & End-to-End Fix Sprint (Completed)
- [x] Deep-read entire codebase (`api/`, `apps/store/`, `apps/admin/`, `apps/mobile/`, `tests/e2e/`) and compile Master Audit Report
- [x] Phase A: Harden backend security, rate-limiters, CSRF, JWT clock race, privacy export/anonymization, logger & cache
- [x] Phase B: Fix backend orders, PayHere verification, Controlled checkout, cart variants/validation, OCR enum, uploads, exports & admin routes
- [x] Phase C: Fix Storefront CSS encoding (`theme.css`), undefined tokens, mobile/desktop spacing collisions, images/fallbacks & GPU animations
- [x] Phase D: Fix Storefront broken functions, Cart sync, StrictMode verify-email, Reviews/Questions product selectors, Checkout/Rx/Complaints/Orders wiring
- [x] Phase E: Fix Admin React 19 Toast crash, Skeleton, Modal scroll/a11y, mobile sidebar z-index, unwired sections & page bugs
- [x] Phase F: Upgrade Mobile app parity & verify API unit/integration tests (`61/61`), production builds (`api`+`store`+`admin`), Playwright E2E (`60/60`), and 142-page Desktop+Mobile audit (`0` critical/console/HTTP/overflow/image errors)

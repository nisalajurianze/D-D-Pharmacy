# Production Integration Runbook

**Document Type:** Runbook / Verification Guide
**Target Environment:** Production
**Last Updated:** July 2026

This runbook outlines the required steps to safely provision, configure, and verify all third-party integrations for the D&D Pharmacy Production Environment.

> [!WARNING]
> Do not expose real Production API keys or secrets in source control. All secrets MUST be injected securely via Vercel (frontend) and Railway (backend) Environment Variables.

---

## 1. Cloudinary (Image & Asset Storage)

### 1.1 Provisioning
1. Log in to the production Cloudinary dashboard.
2. Ensure the "Unsigned Uploads" preset is disabled for security.
3. Retrieve the `Cloud Name`, `API Key`, and `API Secret`.
4. Add these to Railway backend as `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.

### 1.2 Verification
- Upload a new product image via the Admin Dashboard.
- Verify the image renders on the storefront via the Cloudinary CDN URL.
- Delete the product from the Admin Dashboard and verify the asset is removed from the Cloudinary media library (avoids orphaned files).

---

## 2. Resend (Transactional Email)

### 2.1 Provisioning
1. Log in to the production Resend dashboard.
2. Verify the production domain (e.g., `ddpharmacy.lk`) via DNS TXT records.
3. Wait for DNS propagation and domain verification.
4. Generate a production API key with "Sending" permissions only.
5. Add to Railway backend as `RESEND_API_KEY`.
6. Set `EMAIL_FROM_ADDRESS` to a verified address (e.g., `orders@ddpharmacy.lk`).

### 2.2 Verification
- Place a test order on the storefront using a real test email.
- Verify receipt of the "Order Confirmation" email.
- Verify the email sender domain is exactly as configured (no "via resend.dev").

---

## 3. PayHere (Payment Gateway)

### 3.1 Provisioning
1. Log in to the PayHere Merchant Portal.
2. Generate the **Merchant ID** and **Merchant Secret** for the production environment.
3. Configure the `notify_url` in the PayHere dashboard to point to the production API URL: `https://api.ddpharmacy.lk/api/payments/payhere/notify`.
4. Add to Railway backend as `PAYHERE_MERCHANT_ID`, `PAYHERE_SECRET`, `PAYHERE_ENV=production`.

### 3.2 Verification
- Execute a real transaction using a low-value LKR test amount (e.g., Rs. 50).
- Wait for the PayHere Webhook to reach the production backend.
- Verify the Order status transitions automatically from `Pending` to `Paid`.
- (Optional but recommended) Process a refund via the PayHere portal and verify webhook sync.

---

## 4. Turnstile (Cloudflare Bot Protection)

### 4.1 Provisioning
1. Log in to the Cloudflare Dashboard.
2. Navigate to Turnstile and create a new widget.
3. Add the production frontend domains (e.g., `ddpharmacy.lk`, `admin.ddpharmacy.lk`).
4. Copy the `Site Key` and `Secret Key`.
5. Add `VITE_TURNSTILE_SITE_KEY` to Vercel (Storefront and Admin).
6. Add `TURNSTILE_SECRET_KEY` to Railway (Backend).

### 4.2 Verification
- Open the storefront in a fresh Incognito window.
- Attempt to register a new user account.
- Verify the Turnstile widget renders and passes validation without failing the API request.

---

## 5. MongoDB Atlas (Database)

### 5.1 Provisioning
1. Log in to MongoDB Atlas and navigate to the production cluster.
2. Create a dedicated database user with `readWrite` access to the production database only.
3. Whitelist the Railway outbound IP addresses (or allow `0.0.0.0/0` if Railway IPs are dynamic, relying on strong credentials).
4. Copy the Connection String.
5. Add to Railway backend as `MONGODB_URI`.

### 5.2 Verification
- Connect via MongoDB Compass using the production credentials to verify access.
- Deploy the backend and verify it connects successfully without timeouts.
- Verify index creation via the backend logs (Mongoose `autoIndex: true` or manual script).

---

## 6. PDF Malware Scanning (ClamAV)

> [!IMPORTANT]
> Because customers can upload prescription PDFs/Images, we MUST scan them before persisting them or displaying them to pharmacists.

### 6.1 Provisioning
1. Ensure the Railway backend Docker container is running with ClamAV installed and the daemon (`clamd`) running.
2. (Alternative) If using an external ClamAV service, configure the `CLAMAV_URL` and `CLAMAV_PORT`.

### 6.2 Verification
- Obtain a standard EICAR anti-malware test file (e.g., `eicar.txt` renamed to `eicar.pdf`).
- Attempt to upload it as a prescription on the storefront.
- Verify the backend explicitly rejects it with a 400/403 status and logs a security event.

---

## 7. Sign-Off

Before routing real customer traffic to the production domain, the following signatures must be obtained:

- [ ] **Lead Engineer:** Confirms all verification steps above pass.
- [ ] **Pharmacist/Admin Lead:** Confirms they can process an order from start to finish.
- [ ] **Business Owner:** Signs off on PayHere live settlement test.

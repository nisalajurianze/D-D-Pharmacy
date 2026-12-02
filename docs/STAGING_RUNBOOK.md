# 🧪 D&D Pharmacy — Staging & Production Runbook

This document details the configuration requirements, environment setup, and verification routines to certify external third-party integrations in the staging/production environments.

## 1. Environment Variable Setup

Ensure the following variables are set on Railway (API service) and Vercel (Store and Admin apps):

### Backend (Express API)
```env
# Server config
PORT=5000
NODE_ENV=production
CLIENT_URL=https://dd-pharmacy-store.vercel.app
ADMIN_URL=https://dd-pharmacy-admin.vercel.app

# Database & Cache
MONGO_URI=mongodb+srv://...
REDIS_URL=redis://...

# Security & Tokens
JWT_SECRET=super-secret-key-change-in-prod
REFRESH_SECRET=refresh-secret-key-change-in-prod
COOKIE_SECRET=cookie-secret-key-change-in-prod
ENCRYPTION_KEY=32-byte-hex-string-for-backup-crypto

# Third-party APIs
CLOUDINARY_URL=cloudinary://api_key:api_secret@cloud_name
RESEND_API_KEY=re_xxx
PAYHERE_MERCHANT_ID=xxx
PAYHERE_SECRET=xxx
TWILIO_ACCOUNT_SID=xxx
TWILIO_AUTH_TOKEN=xxx
TWILIO_PHONE_NUMBER=xxx
```

### Customer Store (React + Vite)
```env
VITE_API_URL=https://dd-pharmacy-api.railway.app/api
VITE_SITE_URL=https://dd-pharmacy-store.vercel.app
VITE_TURNSTILE_SITEKEY=0x4AAAAAA...
VITE_GOOGLE_CLIENT_ID=xxx
```

### Admin Dashboard (React + Vite)
```env
VITE_API_URL=https://dd-pharmacy-api.railway.app/api
VITE_GOOGLE_CLIENT_ID=xxx
```

---

## 2. Integration Verification Checklist

### A. Cloudinary Media Upload & Scans
1. Upload a valid PDF prescription document.
2. Confirm backend requests malware scanning from ClamAV (or fallback proxy).
3. Verify that the asset status becomes `active` only after malware scan finishes and is stored in `private/`.
4. Try uploading the EICAR standard antivirus test file and ensure it is blocked instantly.

### B. Resend Email Delivery
1. Register a new user and trigger the verification email.
2. Confirm the transaction is sent via Resend API.
3. Check Resend logs for successful deliveries and bounces.

### C. PayHere Webhooks & Signatures
1. Initiate checkout with standard online payment.
2. Verify PayHere sandbox sandbox opens correctly.
3. Complete mock payment.
4. Verify the MD5 signature signature generated match backend logic and transition order to `Paid`.

### D. Redis Cache & Scheduled Maintenance
1. Ensure low-stock emails and backup scripts execute on time.
2. Check logs for clustered PM2 instance check confirmations to verify cron jobs only load once.

---

## 3. Rollback Procedures
- **Database Rollback:** Restore MongoDB cluster from target automated snapshot.
- **Frontend App Rollback:** Revert Vercel deployment to previous successful build tag.
- **Backend App Rollback:** Revert Railway deployment tag or Docker image to stable release digest.

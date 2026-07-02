# Security Notes

- Passwords are hashed with bcrypt before storage.
- Auth endpoints are rate-limited.
- JWT auth is available through bearer tokens or httpOnly cookies.
- Every admin route requires server-side role/permission checks.
- MongoDB query sanitization replaces dangerous keys.
- Upload middleware accepts only JPG, PNG, WebP, and PDF with a configurable size cap.
- Private upload records are modeled with owner, purpose, access, related model, and related ID.
- Chat and chatbot text is normalized as plain text with length limits before storage or auto-reply routing.
- Generated local VAPID private keys are ignored and cached outside `src`; production keys must come from environment variables.
- Helmet, CORS allow-listing, request size limits, and centralized error handling are configured.
- Audit logs are attached to important admin mutations and exports.
- Verified invoices are blocked until payment/order verification.
- Raw card/debit details are not stored; hosted payment gateway metadata is the intended integration boundary.
- Production deployments must use HTTPS and real random secrets.

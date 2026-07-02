# Test Plan

Run these checks before every handoff or deployment.

## Automated

```bash
npm run lint --workspaces --if-present
npm test --workspace @pharmacy/api
npm run build
npm audit --audit-level=high
```

## Browser Smoke

- Store home loads without console errors and shows hero, trust row, product rails, footer, and mobile navigation.
- Store product details load, image gallery works, share copies/opens native share, review breakdown renders, add-to-cart works, and recently viewed appears on home after visiting a product.
- Store cart, checkout, prescription upload, profile, notifications, chat, order invoice, bank receipt upload, and reorder flows remain usable below 390px width.
- Admin login redirects correctly after logout.
- Admin global search opens matching admin pages from the top bar.
- Admin dashboard, products, orders, prescriptions, users, settings, exports, and audit logs load with responsive table/card layouts.

## Release Gates

- No committed `.env`, generated VAPID private key, Cloudinary secret, Resend key, MongoDB URI, JWT secret, or cookie secret.
- `VITE_SITE_URL` is set on the store deployment so `robots.txt`, `sitemap.xml`, canonical URLs, and social metadata use the production domain.
- Railway has `STORE_CLIENT_URL` and `ADMIN_CLIENT_URL` set to the exact Vercel production URLs.
- Prescription medicine, product questions, chat medical requests, and consultations still route to pharmacist/admin review.

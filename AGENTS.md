# AGENTS.md

## Project Name
Premium Pharmacy Web Platform

## Main Goal
Build a premium, smooth, mobile-first pharmacy web platform for a portfolio/business-ready project.

This system must include:
1. Customer Store App
2. Admin Dashboard App
3. Node.js/Express Backend API
4. MongoDB Database
5. Cloudinary Uploads
6. Resend Email Notifications
7. Vercel + Railway Deployment
8. Dockerized Backend

## Core Rules
- Every feature mentioned in the project prompt must be included.
- Do not remove or skip features unless the user explicitly says to remove them.
- If the project is too large, build in phases, but the final architecture/spec must support all features.
- Performance, smoothness, mobile responsiveness, premium design, and security are mandatory.
- Mobile performance must be better than the previous site.
- Do not create a basic-looking template. The UI must look premium, modern, beautiful, and professional.
- Use consistent spacing, button system, card system, animation language, and theme tokens across the whole project.
- Customer Store App and Admin Dashboard App must be separate apps.
- Both apps must connect to the same backend API and MongoDB database.

## Required Tech Stack
- Frontend Store App: React
- Frontend Admin App: React
- Backend: Node.js + Express.js
- Database: MongoDB
- Uploads: Cloudinary
- Email: Resend
- Deployment: Vercel for frontend apps, Railway for backend
- Backend deployment: Docker image/container

## Theme
Light mode:
- Goldish yellow accents
- White background
- Ash/gray secondary backgrounds

Dark mode:
- Goldish yellow accents
- Black/ash backgrounds
- Dark blue sections/tones

Both light and dark mode must be premium, readable, and consistent.

## Performance Rules
- Mobile-first performance is mandatory.
- No lag on mobile.
- Keep JavaScript lightweight.
- Avoid unnecessary packages.
- Avoid heavy animations, parallax, and large sliders.
- Use optimized images through Cloudinary.
- Lazy-load non-critical images/sections.
- Use responsive image sizes.
- Use skeleton/loading states.
- Debounce search and filters.
- Use backend pagination for large lists.
- Use MongoDB indexes for search/filter fields.
- Use backend aggregation for analytics.
- If any animation or feature hurts smoothness, simplify or remove it.

## Animation Rules
- Animations are allowed only if they do not reduce smoothness.
- Use subtle premium micro-interactions.
- Prefer CSS transitions and transform/opacity animations.
- Avoid heavy scroll animations.
- Avoid animating layout-heavy properties.
- Keep animation timing and easing consistent across the whole system.

## Security Rules
- Security is mandatory.
- Never store plain text passwords.
- Use bcrypt or Argon2 where suitable.
- Protect every admin route and API with backend authorization.
- Use role-based access control.
- Validate and sanitize all backend inputs.
- Prevent MongoDB injection.
- Use secure upload validation.
- Do not store card/debit card details.
- Use environment variables for secrets.
- Add audit logs for important admin actions.
- Use rate limiting for sensitive endpoints.
- Do not leak stack traces or secrets in errors.

## Pharmacy Safety Rules
- Do not give automatic medical advice.
- Do not give diagnosis, dosage advice, or automatic medicine recommendations.
- Prescription-related requests must be reviewed by admin/pharmacist.
- Chatbot/auto-reply must redirect medical questions to pharmacist/admin review.
- Prescription medicines must not be automatically sold without review.

## Done Criteria
- Customer Store App works.
- Admin Dashboard App works.
- Backend API works.
- MongoDB schemas/models exist.
- Cloudinary uploads work.
- Resend emails are wired where suitable.
- Store and admin apps are responsive.
- Mobile UI is smooth and premium.
- Security rules are implemented.
- All listed features are included or prepared in phased structure.
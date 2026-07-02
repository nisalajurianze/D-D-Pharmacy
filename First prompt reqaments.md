Phase 1 — Project setup
Read AGENTS.md and the full project prompt. Set up the monorepo structure:

/apps/store
/apps/admin
/api
/docs

Use React for both frontend apps and Node.js/Express for the backend. Add README, .env.example, Dockerfile for backend, .dockerignore, and basic scripts.

Create a clean scalable folder structure. Do not implement all features yet. Prepare architecture for all features listed in the prompt.
Phase 2 — Backend foundation
Build the backend foundation.

Implement:
- Express app setup
- MongoDB connection
- Environment variable validation
- Global error handler
- CORS config for store/admin frontend URLs
- Helmet/security middleware
- Request size limits
- Rate limiting middleware
- Auth middleware
- Role/permission middleware
- Cloudinary config
- Resend config
- Health check route

Create initial models:
- User
- Role/Permission
- Product
- Category
- Order
- PrescriptionRequest
- PaymentReceipt
- Notification
- Setting
- AuditLog

Keep code clean, secure, and scalable.
Phase 3 — Authentication + roles
Implement secure authentication and role-based access control.

Features:
- Customer register/login
- Admin/staff login
- Super Admin seed account
- Password hashing with bcrypt or Argon2
- JWT or httpOnly cookie strategy
- Protected routes
- Role and permission checks
- Account status: active/suspended/deactivated
- Password reset structure where suitable
- Audit logs for login and role changes

Do not rely on frontend-only authorization.
Phase 4 — Customer Store UI foundation
Build the Customer Store App UI foundation.

Implement:
- Premium layout
- Light/dark mode
- Theme toggle
- Navbar with mobile downward dropdown
- Footer with upper footer line
- Home page layout
- Shop page layout
- Product card component
- Product detail page layout
- Cart UI
- Checkout UI
- Profile page layout
- Notification UI
- Chat button/layout placeholders

Focus on beautiful premium mobile-first design and smooth performance.
Use goldish yellow + white/ash for light mode and goldish yellow + black/ash/dark blue for dark mode.
Phase 5 — Admin Dashboard UI foundation
Build the Admin Dashboard App UI foundation.

Implement:
- Admin layout/sidebar/topbar
- Light/dark mode
- Responsive mobile admin layout
- Dashboard cards
- Search/filter/sort UI components
- Responsive table/card list components
- Form components
- Modal/drawer components
- Status chips
- Toast notifications
- Skeleton loaders

Create placeholder pages for every admin section listed in the master prompt.
Keep UI premium, smooth, and consistent with the Customer Store App.
Phase 6 — Products, categories, inventory
Implement products, categories, and inventory.

Backend:
- Product CRUD
- Category CRUD
- Inventory fields
- Stock status
- Low stock threshold
- Batch number
- Expiry date
- Supplier link placeholder
- Cloudinary image upload
- Search/filter/pagination
- MongoDB indexes

Store App:
- Product cards with image focus
- Product details
- Shop filters
- Advanced search suggestions
- Category sections
- Best selling/featured/offers sections

Admin App:
- Product management
- Category management
- Inventory management
- Stock movement logs
- Low stock alerts
- Expiry alerts

Performance must stay smooth.
Phase 7 — Cart, checkout, payments, bill
Implement cart, checkout, payments, and invoice features.

Customer:
- Cart with related suggestions
- Add-to-cart toast/animation
- Checkout with delivery/store pickup
- Bank transfer receipt upload
- Payment method selection from dynamic settings
- Customer order details
- Verified bill download after payment/order verification

Admin:
- Payment method settings
- Bank receipt review
- Mark payment paid/rejected
- Payment status filtering
- Order payment details

Bill:
- Professional invoice layout
- QR verified bill
- Download from customer/admin order details

Do not store raw card details. Payment gateway must be optional and toggled by admin settings.
Phase 8 — Prescription workflow + manual orders
Implement prescription request workflow and admin order creation.

Customer:
- Prescription upload form
- Message/notes field
- Upload history
- Status timeline
- Notifications

Admin:
- Prescription request list
- Secure prescription preview
- Review workflow
- Request re-upload / need more info
- Create order from prescription
- Manual order creation without prescription
- Link created orders to customer
- Show admin-created orders in customer profile

Safety:
No automatic medicine recommendation, diagnosis, or dosage advice.
All prescription-related orders must be reviewed by admin/pharmacist.
Phase 9 — Dynamic CMS content
Implement dynamic admin-editable content.

Admin can manage:
- Home hero
- Banners
- Advertising/promotional posts
- Notice bar
- Home section order
- Health tips/blog posts
- FAQ
- About page content
- Contact details
- Footer content
- Social media links
- Privacy/terms content
- Store logo/name
- Opening hours

Store App should fetch and display dynamic content from MongoDB.
Do not hard-code important public-facing content.
Phase 10 — Chat, chatbot, questions, reviews
Implement communication and support features.

Features:
- Customer-admin chat
- Admin chat management
- Product questions/inquiries
- Admin replies
- Chatbot support for FAQ/order/prescription guidance
- Admin unavailable auto-reply
- Product reviews/ratings
- Complaint/return request system
- Notifications for replies/status changes

Safety:
Chatbot/auto-reply must not give diagnosis, dosage advice, or automatic medicine recommendations.
Complex/medical questions must be handed off to admin/pharmacist.
Phase 11 — Analytics, users, settings, advanced admin
Implement advanced admin features.

Admin:
- User management
- Promote users to admin/staff
- Edit roles/permissions
- Supplier management
- Coupon/promo code system
- Delivery fee settings
- Branch/store settings
- Loyalty points settings
- Appointment/consultation requests
- Product availability requests
- Task assignment
- Internal admin notes
- Notification template editor
- Admin activity logs
- Backup/export options

Analytics:
- Sales Analytics
- Customer Analytics
- Revenue Analytics
- Charts and filters
- Backend aggregation
- Performance-safe reporting
Phase 12 — Security + performance polish
Audit and improve the full project.

Check:
- All admin routes protected
- All APIs have backend permission checks
- Inputs validated/sanitized
- Uploads secured
- File size/type limits enforced
- Rate limits added
- Secrets only in env
- No stack traces leaked
- No raw card details stored
- Audit logs added
- MongoDB indexes added
- Pagination added
- Search debounced
- Images optimized through Cloudinary
- No heavy animations
- Mobile smoothness improved
- Responsive design polished
- README complete
- Deployment guide complete
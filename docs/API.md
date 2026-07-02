# API Notes

Base URL: `/api`

## Public

- `GET /health`
- `GET /home`
- `GET /settings`
- `GET /products`
- `GET /products/:idOrSlug`
- `GET /search?q=vitmin+c`
- `GET /categories`
- `GET /faqs`
- `GET /health-tips`
- `POST /chatbot`
- `GET /invoices/verify/:orderNumber`

## Auth

- `POST /auth/register`
- `POST /auth/login`
- `GET /auth/me`
- `POST /auth/logout`
- `POST /auth/forgot-password`
- `POST /auth/reset-password`

## Customer

- `GET /orders`
- `POST /orders/checkout`
- `GET /orders/:id`
- `PATCH /orders/:id/payment-receipt`
- `GET /orders/:id/invoice`
- `GET /prescriptions`
- `POST /prescriptions`
- `GET /chats`
- `POST /chats`
- `POST /chats/:id/messages`
- `POST /customer/products/:id/availability-request`
- `GET /customer/notifications`
- `POST /customer/product-questions`
- `POST /customer/reviews`
- `POST /customer/complaints`
- `POST /customer/consultations`

## Admin

Admin routes require authentication and backend permissions:

- `GET /admin/dashboard`
- `GET /admin/analytics/sales`
- `GET /admin/analytics/customers`
- `GET /admin/analytics/revenue`
- `GET /admin/exports/:type`
- CRUD resources under `/admin/products`, `/admin/categories`, `/admin/users`, `/admin/product-questions`, `/admin/chats`, `/admin/complaints`, `/admin/reviews`, `/admin/coupons`, `/admin/suppliers`, `/admin/content`, `/admin/advertising-posts`, `/admin/health-tips`, `/admin/faqs`, `/admin/notification-templates`, `/admin/availability-requests`, `/admin/consultations`, `/admin/tasks`, `/admin/uploads`, `/admin/audit-logs`, and `/admin/payments`.
- `PUT /admin/settings/branch`
- `PUT /admin/settings/delivery`
- `PUT /admin/settings/loyalty`
- `PUT /admin/settings/uploadPolicy`

## Safety

Prescription uploads, product questions, chat medical issues, and consultation requests are stored for human review. The API intentionally does not generate diagnosis, dosage advice, or automatic medicine recommendations.

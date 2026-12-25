# REST API

All paths below are relative to `/api`. JSON is used except for image uploads. Errors return `{ "error": "..." }` with an HTTP status. Authentication uses the HttpOnly session cookie. Send credentials with browser requests. Every mutation must include an Origin matching `CLIENT_ORIGINS`.

## Authentication

| Method | Path | Access | Body |
| --- | --- | --- | --- |
| POST | /auth/register | Public | name, 10-digit Indian phone, password (email is not accepted for new customer registration) |
| POST | /auth/login | Public | identifier (Indian mobile, or email for existing accounts/admins), password |
| GET | /auth/me | Signed in | None |
| POST | /auth/logout | Signed in | Empty object |
| PATCH | /auth/profile | Signed in | name, phone (required for customers; normalized to 10 digits) |
| POST | /auth/password | Signed in | current, password |
| POST | /admin/customers/:id/password-reset | Admin | temporaryPassword |

Passwords require 10–72 UTF-8 bytes and at least 10 characters. A password change signs out existing sessions. Profile updates cannot change role or active status.
Indian mobile inputs may include `+91` and spaces; they are stored as ten digits. A temporary password invalidates the customer's sessions and limits the next session to password change and logout until the customer chooses a new password.

## Catalog

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| GET | /settings | Public | Store information and checkout rules |
| GET | /categories | Signed in | List categories |
| POST | /categories | Admin | Create category |
| PUT | /categories/:id | Admin | Replace category fields |
| DELETE | /categories/:id | Admin | Delete an unreferenced category |
| GET | /products | Signed in | Search and paginate products |
| GET | /products/:id | Signed in | Product details |
| GET | /manage/products/:id | Admin | Product details including disabled products |
| POST | /products | Admin | Create product |
| PUT | /products/:id | Admin | Replace product fields |
| PATCH | /products/:id | Admin | Update price, stock or enabled flag |
| DELETE | /products/:id | Admin | Archive a product |
| POST | /media | Admin | Multipart upload with field `image` |

Product query parameters include `search`, `category`, `sort` (newest, name, price-asc, price-desc), `page`, `limit` (1–100), `featured=true`, and `availability` (all, available, out, low, disabled). Use `manage=true` with an admin session to include disabled products. Product PUT and PATCH accept an optional `If-Match` header containing the returned `updatedAt` timestamp to reject stale edits.

Category fields are `name`, optional `description` and optional `image`. Image objects contain `url` and `publicId` returned by the media endpoint. Product bodies contain `name`, `description`, `category` (ID), `pricePaise`, `moq`, `stock`, `unit`, `enabled`, `featured` and `images` (up to five media objects).

## Orders

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| POST | /orders | Customer | Place an order |
| GET | /orders/pickup-slots | Signed in | Available future slots, optionally filtered by `date` |
| GET | /orders | Signed in | Own orders for customers, all orders for admins |
| GET | /orders/:id | Owner or admin | Order and status history |
| POST | /orders/:id/cancel | Owner or admin | Cancel an eligible order |
| PATCH | /orders/:id/status | Admin | Advance status |

Order list parameters are `search`, `status`, `date` (order date), `pickupDate` (YYYY-MM-DD), `upcoming=true` (admin only), and `page`. Pickup-date and upcoming queries sort by pickup time. Order creation accepts a UUID `requestKey`, integer `expectedTotalPaise`, `contact` with name and phone, `pickupStart` from the available slots response, `paymentMethod` of cash or upi, and `items` with product ID and integer quantity. Reuse the same request key when retrying an uncertain submission. Prices are calculated on the server.

The slot response contains `timezone` and `slots` with `date`, `startsAt`, `endsAt`, `timezone` and `remaining`. Orders store the selected schedule in `pickup`. Slots are validated and reserved atomically with stock. Cancellation releases both reservations once.

Valid transitions are pending to accepted or cancelled, accepted to preparing or cancelled, preparing to ready, and ready to completed. Completion records payment at pickup. Cancellation and stock restoration are atomic.

## Administration and notifications

| Method | Path | Access | Description |
| --- | --- | --- | --- |
| GET | /admin/analytics | Admin | Live counts, revenue, alerts and 30-day series |
| GET | /admin/customers | Admin | Search by name, email or phone using `search`, paginate with `page` |
| GET | /admin/customers/:id | Admin | Profile and recent order history |
| PATCH | /admin/customers/:id | Admin | Set `active` boolean |
| PUT | /admin/settings | Admin | Update shop settings |
| GET | /notifications | Signed in | Latest notifications and unread count |
| PATCH | /notifications/:id/read | Owner | Mark one notification read |
| PATCH | /notifications/read-all | Signed in | Mark all own notifications read |

Shop settings require `shopName`, `phone`, `email`, `address`, `minOrderPaise` and `open`. Optional `logo` and `banner` are media objects or null. Empty contact fields are allowed.

Optional `pickupSchedule` contains `days` (ISO weekdays 1–7), `opensAt` and `closesAt` (HH:mm), `durationMinutes` (5–240), and `maxOrders` (1–1000). The address in settings is the physical shop address. Hours and duration cannot change while future reservations exist. Capacity cannot be reduced below existing reservations.

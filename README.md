# Shree Sundha Plast

A single-shop wholesale pre-order and in-store pickup application. Customers and the shop owner use the same React website, with role-specific navigation and server-enforced permissions. Sign-in is required to browse the catalog. Customers select a pickup slot and pay in cash or by UPI at the shop. There is no shipping, delivery address or online payment integration.

## Stack

React, Vite, Tailwind CSS, React Router, Axios, Recharts and Lucide on the client. Express, MongoDB, Mongoose, JWT cookies, bcrypt and Cloudinary on the server.

## Project layout

- `client/src/` contains layouts, pages, components, hooks, context and API services.
- `server/models/` contains the Mongoose schemas and indexes.
- `server/routes/` contains REST endpoints and `server/middleware/` handles authentication.
- `server/services/` contains transactional orders and Cloudinary uploads.
- `server/scripts/` contains the admin provisioning command.
- `server/tests/` and client test files contain automated tests.
- `docs/API.md` documents the endpoints and request shapes.

## Local setup

### Quick local development

Run `npm ci`, then `npm run dev:local`. Open http://localhost:5173.

This starts a persistent local MongoDB replica set and the API and website. On first run it creates `server/.env` with random development secrets and provisions the owner account using `ADMIN_EMAIL` and `ADMIN_PASSWORD` from that file. The database is stored under `server/.cache/local-mongo`. Both locations are ignored by Git. Cloudinary uploads require your own credentials.

Keep the terminal running while using the site. Press Ctrl+C to stop it. This command is for local development only. If you already have a different `server/.env`, use the manual setup below.

### Manual setup

Install Node.js 24 and npm. Use MongoDB Atlas or a local replica set. MongoDB transactions require a replica set or sharded cluster.

1. Run `npm ci` from the repository root.
2. Copy `server/.env.example` to `server/.env`. Set `MONGODB_URI` and a random `JWT_SECRET` of at least 32 characters. Generate one with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`.
3. Optionally copy `client/.env.example` to `client/.env`. Leave `VITE_API_URL` empty for the Vite proxy.
4. Provision the owner as described below.
5. Run `npm run dev`. Open http://localhost:5173. The API listens on port 5000.

The shop starts closed. Sign in as the owner, create categories and products, configure the shop and open it for orders under Shop settings.

### Local MongoDB with Docker

For development, start a single-node replica set:

```powershell
docker run --name sgkpp-mongo -p 127.0.0.1:27017:27017 -d mongo:8 --replSet rs0 --bind_ip_all
docker exec sgkpp-mongo mongosh --eval "rs.initiate({_id:'rs0',members:[{_id:0,host:'localhost:27017'}]})"
```

Wait for the node to become primary. Use `mongodb://127.0.0.1:27017/sgkpp?replicaSet=rs0` locally. If the driver cannot resolve the advertised host, use `mongodb://localhost:27017/sgkpp?replicaSet=rs0` instead. The example is intended for a trusted local machine only.

### MongoDB Atlas

Create a cluster supporting transactions, a database user restricted to the application database, and a network access rule for the server's outbound addresses. Copy the driver connection string into `MONGODB_URI` with a database name. URL-encode credentials when necessary. The server creates indexes on startup. Back up the database and restrict access to its connection string.

### Cloudinary

Create a Cloudinary account and set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` on the server. Admin uploads accept JPEG, PNG and WebP up to 3 MB. Cloudinary stores resized, compressed WebP images. Images remain in Cloudinary across restarts. Without credentials, uploads return a configuration error. Uploaded assets are retained when removed from a product so other references remain valid. Review and remove unused assets in Cloudinary as needed.

### Admin provisioning

Set `ADMIN_EMAIL`, `ADMIN_PASSWORD` and optionally `ADMIN_NAME` in the server environment or its untracked `.env`, then run `npm run seed:admin -w server`. Passwords must be at least 10 characters and at most 72 UTF-8 bytes. The script refuses existing email addresses. Remove the admin password from the environment file after provisioning. Public registration always creates a customer.

## Environment variables

| Variable | Location | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | Server | Replica-set or Atlas connection string |
| `JWT_SECRET` | Server | Random signing secret, at least 32 characters |
| `NODE_ENV` | Server | Set to `production` on Render |
| `PORT` | Server | HTTP port, supplied by Render |
| `CLIENT_ORIGINS` | Server | Comma-separated exact frontend origins without trailing slashes |
| `SHOP_TIMEZONE` | Server | IANA timezone for order tokens and daily reports, default `Asia/Kolkata` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Server | Image storage credentials |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Seed command only | Temporary provisioning inputs |
| `VITE_API_URL` | Client | Same-origin API path `/api` |
| `RENDER_API_ORIGIN` | Vercel | HTTPS origin of the Render service |
| `PROXY_SHARED_SECRET` | Vercel and Render | Shared random secret for signed client IP forwarding |

Never commit real credentials. All `VITE_` variables are public in the browser bundle.

## Deployment

Follow [the public cloud deployment guide](docs/CLOUD-DEPLOYMENT.md) for the complete Vercel, Render, Atlas and Cloudinary setup, owner provisioning and multi-device verification.

### Render

Use the included `render.yaml` Blueprint or create a Node web service from the repository root. Set the build command to `npm ci` and start command to `npm run start -w server`. Configure the server variables above. Set `CLIENT_ORIGINS` to the exact HTTPS frontend origin and `PROXY_SHARED_SECRET` to the Vercel value. Use an Atlas connection string and provision the admin using a secure one-off shell with the same environment. The health endpoint is `/api/health`.

### Vercel

Import the repository with the root directory set to the repository root. The included `vercel.json` builds the client into `client/dist` and serves SPA routes. Set `VITE_API_URL=/api`, `RENDER_API_ORIGIN` to the HTTPS Render origin and `PROXY_SHARED_SECRET` to the shared secret, then deploy. Update Render's allowed origins to include the deployed frontend.

The Vercel function proxies `/api` to Render. Production authentication uses secure HttpOnly SameSite=Lax cookies on the public website domain. A custom domain is optional.

## Tests

Run `npm test` for server integration tests and client component tests. The server suite starts a temporary MongoDB replica set using `mongodb-memory-server`. Its first run may download a MongoDB binary, so network access and a supported platform are required. Set `MONGOMS_SYSTEM_BINARY` to a compatible installed binary if downloads are unavailable. Tests use an isolated temporary database. Run `npm run build` to verify the production client bundle.

## Business and security decisions

- Prices and totals are stored as integer paise. The interface displays INR. Checkout sends the displayed total for comparison, and the server calculates the authoritative total.
- Orders reserve stock and receive a shop-local daily token inside a MongoDB transaction. The shop settings document serializes checkout against shop closure. A client-generated request key makes retries idempotent.
- Customers and admins may cancel pending or accepted orders. Cancellation restores stock once in the same transaction. Completed orders are paid at pickup and count toward revenue.
- Pickup slots use the shop timezone and the operating days, hours, duration and capacity configured in Shop settings. Customers can book available future slots within 14 days. Stock and slot capacity are reserved in the same transaction and released once on cancellation.
- Operating days, hours and duration cannot change while future slots have reservations. Capacity may change if it remains at least as high as existing bookings.
- On server startup, the pickup-only migration removes legacy customer delivery addresses. Historical orders without a slot remain visible as unscheduled. Back up the database before upgrading. The shop address remains available for customers to locate the store.
- Product removal archives the product so historical orders and stock restoration remain valid. Categories with referenced products cannot be deleted.
- Product availability depends on the enabled flag and current stock meeting MOQ. Product edits use the last update timestamp to detect stale edits in the interface.
- Customer carts persist in browser storage per account. Cart contents and prices are refreshed before checkout. Order history and notifications live in MongoDB.
- Sessions expire after eight hours. Logout, password changes and account deactivation invalidate existing sessions. Cookies are HttpOnly and secure in production. Mutating requests require an allowed Origin.
- Rate limits are process-local. For multiple API instances, configure a shared rate-limit store and operational monitoring before scaling.

## Implementation phases

| Phase | Implementation and files | Verification |
| --- | --- | --- |
| 1 | Workspace and API setup in `package.json`, `client/vite.config.js`, `server/app.js`, `server/server.js` | API imports and client build |
| 2 | Schemas and indexes in `server/models/index.js`, configuration in `server/config/env.js` | Replica-set integration suite |
| 3 | Authentication in `server/routes/auth.js`, `server/middleware/auth.js`, `server/scripts/seed-admin.js` | Registration, login and authorization tests |
| 4 | Storefront layouts and styling in `client/src/layouts/`, `client/src/pages/Store.jsx`, `client/src/styles.css` | Browser preview and client build |
| 5 | Catalog and search in `server/routes/catalog.js`, `server/utils/search.js`, `client/src/hooks/` | Product card and search tests |
| 6 | Cart and checkout in `client/src/context/AppContext.jsx`, `client/src/pages/Cart.jsx` | MOQ, stock, price and shop-rule tests |
| 7 | Tokens and tracking in `server/services/orders.js`, `server/routes/orders.js`, `client/src/pages/Orders.jsx` | Concurrency, cancellation and transition tests |
| 8 | Dashboard and analytics in `client/src/pages/Admin.jsx`, `server/routes/admin.js` | Revenue and analytics tests |
| 9 | Product and category management in `client/src/pages/Admin.jsx`, `server/routes/catalog.js`, `server/services/media.js` | Catalog CRUD and archival tests |
| 10 | Order and customer management in `client/src/pages/Admin.jsx`, `server/routes/admin.js` | Status and account activation tests |
| 11 | Settings, notifications and inventory in `server/routes/admin.js`, `server/services/orders.js`, `client/src/pages/Orders.jsx` | Settings and notification tests |
| 12 | Security, tests and deployment in `server/utils/`, `server/tests/`, `client/src/components/store.test.jsx`, `render.yaml`, `vercel.json`, `docs/API.md` | Full test suite and production build |

Real Atlas and Cloudinary credentials are required to verify hosted integrations.

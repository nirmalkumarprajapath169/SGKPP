# Public cloud deployment

The public website runs on Vercel. Its same-origin `/api` function forwards requests to the Render API over HTTPS. Render connects to one MongoDB Atlas database and Cloudinary. Customers and admins use the same website URL on every device. The developer's computer is not part of the production deployment.

## 1. Prepare the accounts

Create a Vercel project, a Render workspace, a MongoDB Atlas cluster and a Cloudinary account. Use a Git repository containing the application, including `api/`, `deployment/`, `render.yaml` and `vercel.json`. Never commit `.env` files or credentials.

Choose a Render web service plan with the uptime and resource limits your business needs. Free services can sleep and have cold starts. For continuous availability, choose an always-on plan. Select an Atlas tier with appropriate backup and capacity features.

## 2. Configure Atlas and Cloudinary

1. Create an Atlas database user with read/write access limited to the application database, such as `sgkpp`. Change streams and transactions require a supported replica-set or sharded deployment.
2. In Atlas Network Access, allow the Render service's outbound IP ranges. Render lists them in the service's connection information. Use private networking if available. Avoid unrestricted network access where possible.
3. Copy the Atlas driver SRV connection string, including the database name, into Render's secret `MONGODB_URI`. Percent-encode special characters in credentials.
4. Copy the Cloudinary cloud name, API key and API secret into the corresponding Render secrets. Images are uploaded to Cloudinary and their secure URLs are stored in Atlas.

## 3. Create the Vercel project

Import the repository with the repository root as the project root. The included configuration builds `client/dist`, serves SPA routes and deploys the API proxy function. Use Node.js 24. Set these environment variables for Production.

| Variable | Value |
| --- | --- |
| `VITE_API_URL` | `/api` |
| `RENDER_API_ORIGIN` | Render service HTTPS origin, for example `https://sgkpp-api.onrender.com` |
| `PROXY_SHARED_SECRET` | A random secret, identical to the Render value |

The Render URL and secret are server-side function variables. Do not prefix them with `VITE_`. Use the final public Vercel domain or your custom domain as the website URL. Disable deployment protection for the intended public production domain if required. Preview deployments need their own explicitly configured origins and environment variables.

Generate independent secrets for `JWT_SECRET` and `PROXY_SHARED_SECRET` with the following command, once per secret.

```sh
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

## 4. Deploy Render

Create a Blueprint from `render.yaml` or a Node web service from the repository root. The build command is `npm ci`, the start command is `npm run start -w server`, and the health check is `/api/health`. Use Node.js 24. Render supplies `PORT`.

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `MONGODB_URI` | Atlas SRV connection string with database name |
| `JWT_SECRET` | Independent random secret of at least 32 characters |
| `PROXY_SHARED_SECRET` | Same secret as Vercel, at least 32 characters |
| `CLIENT_ORIGINS` | Exact public website origin, e.g. `https://shop.example.com`, without a trailing slash |
| `SHOP_TIMEZONE` | Shop IANA timezone, e.g. `Asia/Kolkata` |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |

For multiple approved website domains, separate exact HTTPS origins with commas. Do not use wildcard origins. Production startup rejects missing cloud credentials and local database or origin settings. The proxy uses secure HttpOnly SameSite=Lax cookies on the website domain. Mutating API requests must carry an approved Origin. The signed client IP forwarded by the proxy preserves per-client rate limiting.

Deploy Render, verify its health endpoint, set its origin in Vercel, then redeploy Vercel. If you add a custom domain, update `CLIENT_ORIGINS` and redeploy Render before using it. Both platforms provide HTTPS for their managed domains.

## 5. Provision the owner

Run `npm run seed:admin -w server` from a secure Render shell or one-off job with the production `MONGODB_URI`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` and optional `ADMIN_NAME` supplied as secrets. If your plan lacks shell access, run the command from a trusted machine temporarily allowlisted in Atlas. Use a unique strong password. The command refuses an existing email. Remove the temporary admin password after provisioning and remove any temporary Atlas IP access rule.

Sign in at the public website, configure the shop and pickup schedule, add categories and products, upload an image and open the shop for orders. Public registration creates customer accounts only.

## 6. Verify from two devices

1. Open the public HTTPS URL on a phone using mobile data and on a laptop using a different connection.
2. Sign in as a customer on both devices and as an admin in a separate browser. Place a pickup order. Check the token, schedule, total and unpaid status.
3. Verify that the order appears in the admin dashboard and on the customer's second device. Change its status through completion and confirm the payment timestamp.
4. Change product price or stock as admin and confirm the customer catalog updates. Test simultaneous checkout against limited stock and slot capacity. Cancel an eligible order and check restored stock and slot capacity.
5. Upload an image, restart the API, and confirm the image remains available. Check the mobile admin navigation, tables and settings.
6. Switch off the development computer and repeat the public URL check.

Database change streams send authenticated invalidation events to active clients. The browser also refreshes visible data every 15 seconds as a fallback during disconnections. Vercel function streams can time out and reconnect automatically. Background tabs may refresh when focused. Checkout and inventory updates remain transactional in Atlas.

## Operations and troubleshooting

- If sign-in fails, check the Vercel function's Render origin and shared secret, the exact `CLIENT_ORIGINS`, HTTPS and the browser's same-origin `/api` requests. Existing sessions from older releases require a fresh sign-in.
- If Render is unhealthy, inspect logs for missing variables, Atlas network access or database permissions. `/api/health` returns 503 when the database is disconnected.
- If uploads fail, check Cloudinary credentials and use JPEG, PNG or WebP files up to 3 MB. This leaves room for multipart overhead within Vercel's default function request limit.
- If updates are delayed, check change-stream permissions and platform function logs. Polling continues if the live connection is unavailable.
- Back up Atlas before upgrades. Startup removes legacy customer delivery addresses. Historical orders without pickup schedules remain unscheduled.
- Rate limits are process-local. Use a shared rate-limit store before scaling Render to multiple instances. Monitor service health, Atlas backups, Cloudinary usage and platform quotas.
- Cloud credentials and live deployment must be verified in your own accounts. Local tests cannot establish public availability.

## Platform references

- [Vercel routing and external rewrites](https://vercel.com/docs/routing/rewrites)
- [Vercel function limits](https://vercel.com/docs/functions/limitations)
- [Render environment variables](https://render.com/docs/configure-environment-variables)
- [Render outbound IP addresses](https://render.com/docs/outbound-ip-addresses)
- [Render health checks](https://render.com/docs/health-checks)
- [Atlas driver connections](https://www.mongodb.com/docs/atlas/driver-connection/)

# YasGo Backend

Express, MongoDB, and Socket.IO API for the YasGo internship project.

## Included features

- Accounts, email password recovery, JWT access tokens, and rotating refresh sessions.
- Public profiles, ratings, completed-delivery counts, and private/public uploads.
- Vehicles, driver applications, manual admin approval, and audit logs.
- The complete 2026 catalogue of 69 Algerian wilayas.
- Delivery requests, driver trips, proximity matching, and price ranges.
- Offers, counteroffers, expiration, acceptance, and the 80/20 commission split.
- Delivery status transitions, live location updates, and the arrival-radius rule.
- Cached OSRM road routing with real driving geometry, distance, and duration.
- Participant reviews and administration endpoints.
- Authenticated Socket.IO rooms and resource subscriptions.

## Local setup

1. Open the included `.env` and add your MongoDB and SMTP values.
2. Add `ADMIN_EMAIL`, `ADMIN_PHONE`, and `ADMIN_PASSWORD` if you want the seed command to create an admin.
3. Install dependencies with `npm install`.
4. Run `npm run seed` to seed the wilayas and optional admin.
5. Run `npm run dev`.

The value currently in `ACCESS_TOKEN_SECRET` is for local development only.
Change it before deploying the application.

The API is served under `/api/v1`. `GET /api/v1/health` is public. The server also seeds missing wilayas when it starts.

Uploaded files are stored in the directory configured by `UPLOAD_DIR`. The default local directory is ignored by Git.

Road routes use `OSRM_BASE_URL`. It defaults to the public OSRM demo server for
local development; point it to a managed or self-hosted OSRM instance before
running production traffic.

The React client keeps the access token in memory and sends it using the
`Authorization: Bearer <token>` header. The refresh token is never exposed to
React; the browser sends its HTTP-only cookie only to authentication routes.

## Render backend and Vercel frontend

Recommended production domains are `https://app.yasgo.com` for Vercel and
`https://api.yasgo.com` for Render. Because both hosts share `yasgo.com`, the
refresh cookie can remain `SameSite=Lax` while CORS still restricts browser
requests to the exact frontend origin.

Set these backend variables on Render:

```text
NODE_ENV=production
CLIENT_ORIGIN=https://app.yasgo.com
TRUST_PROXY=1
REFRESH_COOKIE_SAME_SITE=lax
MONGODB_URI=<production MongoDB URI>
ACCESS_TOKEN_SECRET=<long random secret>
VAPID_PUBLIC_KEY=<generated public key>
VAPID_PRIVATE_KEY=<generated private key>
VAPID_SUBJECT=mailto:admin@yasgo.com
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_FORCE_IPV4=true
SMTP_USER=<gmail mailbox>
SMTP_PASSWORD=<gmail app password, not the normal account password>
EMAIL_FROM=YasGo <same mailbox or a verified sender>
```

For Gmail, create an App Password after enabling 2-Step Verification. Do not
use the local placeholder sender `no-reply@yasgo.test`; the server falls back
to `SMTP_USER` when that placeholder is configured, but production should set
`EMAIL_FROM` to the authenticated mailbox or another sender verified by the
SMTP provider.

Free Render web services block outbound SMTP ports. For a free Render service,
use an HTTPS email provider such as Resend instead of SMTP:

```text
EMAIL_PROVIDER=resend
RESEND_API_KEY=re_<sending-only-key>
EMAIL_FROM=YasGo <no-reply@verified-yasgo-domain.com>
```

The Resend API uses HTTPS (port 443). Verify the sending domain in Resend
before using a production sender address.

If you do not own a domain yet, Brevo can use a verified sender address (for
example, your existing Gmail address) and its HTTPS API:

```text
EMAIL_PROVIDER=brevo
BREVO_API_KEY=xkeysib-<api-key>
EMAIL_FROM=YasGo <your-verified-email@gmail.com>
```

Create the sender in Brevo and click the verification link delivered to that
mailbox. Brevo's free plan includes up to 300 emails per day. The API uses
HTTPS, so it works on Render Free; do not configure Brevo's SMTP relay there.

For the current `yas-go.vercel.app` + `yasgo.onrender.com` deployment, the
frontend proxies `/api/v1/*` to Render through `vercel.json`. Keep
`VITE_API_URL=/api/v1`, `CLIENT_ORIGIN=https://yas-go.vercel.app`, and
`REFRESH_COOKIE_SAME_SITE=lax`. The browser then treats the HTTP-only refresh
cookie as first-party instead of relying on cross-site cookies that Safari may
block.

Generate the VAPID pair once and keep it stable:

```text
npx web-push generate-vapid-keys --json
```

On Vercel, set the build-time variables:

```text
VITE_API_URL=/api/v1
VITE_SOCKET_URL=https://api.yasgo.com
```

Render's default filesystem is ephemeral. This backend currently stores
uploads on disk, so either attach a persistent disk and set `UPLOAD_DIR` to a
directory under its mount path, or replace local storage with object storage
before accepting production driver documents.

## Commands

```text
npm run dev        Start with Nodemon
npm start          Start normally
npm run seed       Seed wilayas and the configured admin
npm test           Run integration tests
npm run test:watch Run tests in watch mode
```

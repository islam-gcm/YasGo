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

## Commands

```text
npm run dev        Start with Nodemon
npm start          Start normally
npm run seed       Seed wilayas and the configured admin
npm test           Run integration tests
npm run test:watch Run tests in watch mode
```

# YasGo Backend Handbook

> The presentation-ready project brief is [`../presentation/YASGO_DOCUMENTATION.md`](../presentation/YASGO_DOCUMENTATION.md), and the current REST contract is [`../openapi.yaml`](../openapi.yaml).

This document explains the YasGo backend architecture, database models, security, business flows, tracking, real-time communication, and testing.

YasGo connects users who need inter-wilaya merchandise delivery with approved drivers who already plan to travel between cities. Administrators verify drivers and supervise the platform.

The backend uses:

- Node.js and Express 5
- MongoDB and Mongoose
- CommonJS (`require` and `module.exports`)
- JSON Web Tokens for access tokens
- Rotating opaque refresh tokens
- Socket.IO for real-time events
- Zod for validation
- Multer for file uploads
- Brevo or Resend HTTPS delivery for password-reset email, with SMTP retained
  only as a local compatibility option
- Vitest, Supertest, and MongoDB Memory Server for integration tests

The mobile-first frontend is implemented with React and Vite. It uses Leaflet with OpenStreetMap tiles for route previews and live-delivery tracking.

## Table of contents

1. [System architecture](#1-system-architecture)
2. [Application startup](#2-application-startup)
3. [Project structure](#3-project-structure)
4. [Request lifecycle](#4-request-lifecycle)
5. [Database models](#5-database-models)
6. [Authentication](#6-authentication)
7. [Authorization](#7-authorization)
8. [Driver approval](#8-driver-approval)
9. [Wilaya catalogue](#9-wilaya-catalogue)
10. [Delivery requests](#10-delivery-requests)
11. [Driver trips and matching](#11-driver-trips-and-matching)
12. [Pricing](#12-pricing)
13. [Offers and counteroffers](#13-offers-and-counteroffers)
14. [Delivery lifecycle](#14-delivery-lifecycle)
15. [Tracking and arrival geofence](#15-tracking-and-arrival-geofence)
16. [Real-time communication](#16-real-time-communication)
17. [Reviews and profiles](#17-reviews-and-profiles)
18. [Administration and auditing](#18-administration-and-auditing)
19. [Uploads and storage](#19-uploads-and-storage)
20. [Validation and errors](#20-validation-and-errors)
21. [Rate limiting and security](#21-rate-limiting-and-security)
22. [Pagination](#22-pagination)
23. [Environment configuration](#23-environment-configuration)
24. [Seed system](#24-seed-system)
25. [Testing](#25-testing)
26. [Important internship simplifications](#26-important-internship-simplifications)
27. [Running the backend](#27-running-the-backend)

## 1. System architecture

```mermaid
flowchart LR
    Client["React client<br/>(implemented later)"] -->|REST| Express["Express API"]
    Client -->|Socket.IO| Socket["Real-time server"]

    Express --> Middleware["Authentication<br/>Authorization<br/>Validation"]
    Middleware --> Routes["Routes"]
    Routes --> Controllers["Controllers"]
    Controllers --> Services["Services"]
    Controllers --> Models["Mongoose models"]
    Services --> Models

    Models --> MongoDB["MongoDB"]
    Controllers --> Files["Local file storage"]
    Controllers --> Socket
```

The backend has two communication channels:

- REST endpoints create, update, and read application data.
- Socket.IO informs connected clients immediately when important data changes.

MongoDB remains the source of truth. Socket events contain small update notifications; the client can request the complete resource through REST.

## 2. Application startup

The entry point is `backend/src/server.js`.

When the backend starts, it:

1. Loads the Express application.
2. Connects to MongoDB.
3. Inserts any missing wilayas.
4. Creates an HTTP server.
5. Attaches Socket.IO to the HTTP server.
6. Starts listening on the configured port.

Conceptually:

```js
await connectDatabase();
await seedWilayas();

server = http.createServer(app);
initializeSocket(server);
server.listen(port);
```

The server listens for `SIGINT` and `SIGTERM`. During shutdown it stops accepting requests and disconnects from MongoDB cleanly.

`backend/src/app.js` creates the Express application, applies global middleware, and mounts all route groups under `/api/v1`.

Global middleware includes:

- `helmet` for security-related HTTP headers.
- `cors` to allow the configured React client.
- `express.json` to read JSON request bodies.
- `cookieParser` to read the refresh-token cookie.
- `trust proxy` for correct client IP handling behind a proxy.

## 3. Project structure

```text
backend/
  src/
    config/       MongoDB connection
    controllers/  HTTP request and response logic
    data/         Static wilaya seed data
    middleware/   Authentication, authorization, validation and errors
    models/       Mongoose schemas and models
    routes/       Endpoint definitions
    seeds/        Wilaya and admin seeding
    services/     Reusable business rules
    utils/        Small technical helpers
    validators/   Zod request schemas
    app.js         Express application
    server.js      HTTP and Socket.IO startup
    socket.js      Real-time authentication and subscriptions
  tests/           Integration tests
  uploads/         Local uploaded files, ignored by Git
  .env             Local configuration and secrets
```

### Routes

Routes connect an HTTP method and path to middleware and a controller.

```js
vehicleRouter.post(
  "/",
  authorizeRoles("driver"),
  validate(vehicleSchema),
  createVehicle,
);
```

Routes should describe access requirements, not contain business logic.

### Controllers

Controllers use Express `req` and `res`:

```js
const controller = async (req, res) => {
  const input = req.validated.body;
  const result = await performOperation(input);
  res.status(201).json({ success: true, data: result });
};
```

`req` contains incoming information:

```text
req.body       JSON body
req.params     URL parameters
req.query      Query-string values
req.user       Authenticated user
req.file       Uploaded file
req.cookies    Browser cookies
req.ip         Client IP address
```

`res` constructs the outgoing response:

```text
res.json(...)
res.status(...)
res.send()
res.sendFile(...)
```

### Services

Services contain reusable business logic:

- `authService`: accounts and passwords.
- `refreshSessionService`: refresh-token sessions and rotation.
- `pricingService`: delivery price ranges and commission splits.
- `pushService`: Web Push notifications for available drivers whose browser is not connected.
- `resourceService`: owned-file and wilaya verification.
- `auditService`: administrative audit records.
- `emailService`: password-reset email.

### Models

Models describe MongoDB documents, validation, relationships, and indexes.

### Middleware

Middleware runs before controllers and can reject a request before business logic executes.

## 4. Request lifecycle

A protected request normally follows this path:

```text
Client
  → Route
  → authenticate
  → authorize role or approved driver
  → validate request
  → Controller
  → Service / Mongoose model
  → MongoDB
  → JSON response
```

For example, creating a vehicle follows:

```text
POST /api/v1/vehicles
  → authenticate
  → driver role check
  → vehicle body validation
  → createVehicle
  → verify registration file
  → Vehicle.create
  → 201 Created
```

## 5. Database models

### User

Stores account identity and public statistics:

- Full name, email and phone.
- Password hash.
- Role: `user`, `driver`, or `admin`.
- Status: `active`, `inactive`, or `blocked`.
- Avatar reference.
- Cached average rating.
- Cached completed-delivery count.
- Driver online/offline state and the time it last changed.
- Authentication version used to invalidate tokens.

Passwords are never stored as plain text. Sensitive password and reset fields are excluded from normal queries and responses.

### RefreshSession

Represents one login or device session:

- User reference.
- Token-family identifier.
- Current refresh-token hash.
- Previously used token hashes.
- Expiration and revocation information.
- User agent and IP address.

The raw refresh token is never stored in MongoDB.

### FileAsset

Stores metadata about an uploaded file:

- Owner.
- Random storage key.
- Original name.
- MIME type and size.
- Purpose.
- Public or private visibility.

The file bytes remain on disk; MongoDB stores only metadata.

### Vehicle

Stores a driver's vehicle:

- Make, model and year.
- Registration number.
- Weight and optional volume capacity.
- Whether refrigeration equipment is available.
- Carte grise number.
- Registration-document reference.
- Active status.

Private registration information is never included in a public profile.

### DriverApplication

Connects a driver, vehicle and verification documents:

- Driving-licence number and issuance date.
- Licence file.
- Casier judiciaire number.
- Criminal-record file.
- Status: `pending`, `approved`, `changes_requested`, or `rejected`.
- Requested document types when a clearer upload is needed.
- Admin reviewer, timestamp and decision note. Approval emits the one-time driver welcome notification.

Only one current application is allowed per driver.

### Wilaya

Stores:

- Official code.
- Arabic and French names.
- GeoJSON centre coordinate.
- Active status.

The seed contains the 69 wilayas defined by Algeria's 2026 territorial division.

### DeliveryRequest

Created by a normal user and contains:

- Sender.
- Pickup and destination.
- Product details, weight and dimensions.
- Whether a refrigerated vehicle is required.
- Optional product image.
- Preferred date.
- Publication mode (`now` or `scheduled`), publication timestamp, optional 30-minute matching expiry, and matching status.
- Status: `pending`, `negotiating`, `accepted`, or `cancelled`.

Pickup and destination contain a wilaya reference, address, and exact GeoJSON coordinate.

### DriverTrip

Created by an approved driver and contains:

- Driver and vehicle.
- Departure wilaya service area (canonicalized by the backend; no exact pickup point required from the driver).
- Optional arrival wilaya; omitting it creates an open-destination trip.
- Departure time.
- Day/night shift.
- Status: `active`, `closed`, or `cancelled`.

The arrival is optional because a driver may not have a fixed final destination.

### Offer

Stores each offer and counteroffer separately:

- Delivery request and trip.
- Driver.
- Account that created the offer.
- Previous offer reference.
- Total, driver share and YasGo share. The split is serialized only for drivers and admins; customers see only the negotiated total.
- Expiration and terminal-state information.

Statuses:

```text
pending | accepted | declined | superseded | expired
```

### Delivery

Created when an offer is accepted. It connects the request, sender, driver, trip, and accepted offer.

Statuses:

```text
accepted | picked_up | in_transit | arrived | delivered | cancelled
```

`request` is unique, preventing two deliveries for one request.

### LocationUpdate

Stores tracking data:

- Delivery and assigned driver.
- GeoJSON coordinate.
- GPS accuracy.
- Device timestamp.

### Review

Stores delivery feedback:

- Delivery.
- Reviewer.
- Reviewed account.
- Rating from 1 to 5.
- Optional comment.

A unique index on delivery and reviewer prevents duplicate reviews.

### AuditLog

Stores immutable administrative activity:

- Admin actor.
- Action name.
- Target model and ID.
- Changed fields.
- IP address and user agent.
- Creation timestamp.

## 6. Authentication

### Registration

`POST /api/v1/auth/register`

The backend validates the account, normalizes the email, checks email and phone uniqueness, hashes the password with bcrypt, and creates a user or driver. Public registration cannot create admins.

### Login

`POST /api/v1/auth/login`

Login verifies the password and account status, then creates:

- A short-lived JWT access token returned in JSON.
- A long-lived opaque refresh token stored in an HTTP-only cookie.
- A refresh-session document containing only token hashes.

The access token contains only:

```js
{
  sub: user.id,
  role: user.role,
  ver: user.authVersion,
  type: "access"
}
```

The client sends it with:

```http
Authorization: Bearer ACCESS_TOKEN
```

### Refresh rotation

`POST /api/v1/auth/refresh`

Every refresh operation:

1. Validates the HTTP-only cookie.
2. Records the current token hash as used.
3. Creates a new refresh token and hash.
4. Replaces the cookie.
5. Returns a new access token.

Reusing an old refresh token is treated as possible theft. The session is revoked and the account must sign in again.

### Logout

`POST /api/v1/auth/logout`

Logout revokes the current refresh session and clears the browser cookie.

### Password change

`PATCH /api/v1/auth/me/password`

The current password is required. A successful change increments `authVersion` and revokes all refresh sessions, immediately invalidating old access and refresh tokens.

### Forgotten password

`POST /api/v1/auth/forgot-password` creates a random reset token and stores only its hash. The email receives the raw token. The reset expires after 30 minutes.

The response is identical for known and unknown email addresses, preventing account enumeration.

`POST /api/v1/auth/reset-password` consumes the token, sets the new password, increments `authVersion`, and revokes active sessions.

## 7. Authorization

Authentication answers: "Who are you?"

Authorization answers: "Are you allowed to do this?"

`authenticate` verifies the access token, loads the user, checks account status, and places the result in `req.user`.

`authorizeRoles` restricts a route by role:

```js
authorizeRoles("user")
authorizeRoles("driver")
authorizeRoles("admin")
```

`requireApprovedDriver` checks both the driver role and an approved driver application.

`requireOnlineDriver` checks the driver's persisted availability state. It is
used on request-discovery routes so an offline driver cannot continue polling
for new work from another tab or an older client.

Controllers additionally enforce ownership and participation. For example, knowing a delivery ID does not allow an unrelated account to read it.

## 8. Driver approval

```text
Driver registers
  → uploads private documents
  → creates vehicle
  → submits application
  → admin reviews application
  → approved driver publishes trips
```

The application service verifies:

- The vehicle belongs to the driver and is active.
- Licence and criminal-record files belong to the driver.
- Every file has the required purpose.
- The driving licence is at least two years old.

The client cannot submit an approved status. Only an admin can approve or reject an application.

A rejected driver can correct and resubmit the application. An approved application cannot be replaced through the correction endpoint.

### Driver online/offline availability

After approval, the driver's home screen exposes one large availability
control. The backend stores `isOnline` on the User document and updates
`availabilityChangedAt` only when the value actually changes. Going online may
also store a temporary last-known GeoJSON point for nearby-match ranking; it is
cleared on offline and never serialized as public profile data.

```text
Approved driver + location permission
  → capture a current point while going online
  → PATCH /api/v1/drivers/me/availability
  → validate availability and optional GeoJSON point
  → persist availability, temporary point, and change time
  → return the refreshed private account
```

Location permission is a client-side prerequisite because the browser owns the
permission prompt. The API independently enforces active-account and approved-
driver authorization. Going offline does not cancel trips or active deliveries;
it only stops discovery of new requests. If an administrator blocks or
deactivates a driver, the backend also forces `isOnline` to `false`.

## 9. Wilaya catalogue

Locations use GeoJSON:

```json
{
  "type": "Point",
  "coordinates": [3.0588, 36.7538]
}
```

GeoJSON order is `[longitude, latitude]`, not `[latitude, longitude]`.

Wilaya endpoints are public:

```http
GET /api/v1/wilayas
GET /api/v1/wilayas/:code
```

The server automatically inserts missing wilayas during startup. `npm run seed` performs the same wilaya upserts and can also create an admin.

## 10. Delivery requests

Only a normal user can create a delivery request.

`POST /api/v1/delivery-requests` validates the product and its refrigeration requirement, resolves wilaya codes, verifies an optional product-image file, and creates a request with status `pending`.

The owner can edit only while the status is:

```text
pending | negotiating
```

Cancellation is a soft operation. The request remains in MongoDB as `cancelled`.

Cancelling also closes pending offers with `request_cancelled` and notifies affected drivers. Conditional updates prevent a cancellation from overwriting a request that another operation has already accepted.

## 11. Driver trips and matching

Only an approved driver can publish a trip.

The backend verifies that the selected vehicle is active and belongs to the driver.
The driver supplies only a starting wilaya and an optional destination wilaya.
The API resolves their canonical labels and center coordinates itself, so the
driver does not disclose an exact address and cannot submit manipulated route
coordinates. A departure in the current minute is valid; past departures are
rejected.

Matching:

1. Loads pending or negotiating delivery requests.
2. Keeps pickups in the driver's selected starting wilaya.
3. Removes products exceeding vehicle capacity.
4. Removes cold-chain requests when the trip's vehicle is not refrigerated.
5. When the trip has an arrival, keeps destination-compatible requests.
6. Keeps only requests scheduled at or after the trip departure.
7. Calculates approximate pickup distance from the starting wilaya centre.
8. Sorts nearest pickup to furthest pickup.
9. Applies pagination.

The product flow remains trip-first: a driver publishes a trip before seeing relevant requests. The driver must also be online to load matches. When a new delivery request is created, real-time and push notifications are sent only to compatible trip owners whose accounts are currently online.

## 12. Pricing

Distance is calculated with the Haversine formula. The internship version approximates road distance as:

```text
road distance = geographic distance × 1.17
```

The price estimate considers:

- Distance.
- Vehicle capacity.
- Vehicle year.
- Day or night shift.
- Whether the request requires refrigeration.

Conceptually:

```text
base = max(500, distanceKm × 15)

minimum =
  base
  × capacity factor
  × age factor
  × shift factor
  × refrigeration factor

maximum = minimum × 1.25
```

Night shift uses a `1.15` factor. A request requiring refrigeration also uses a `1.15` factor; a normal request uses `1.00`, even if the selected vehicle happens to be refrigerated. Prices are rounded to the nearest 100 DA.

The driver interface turns this permitted range into a bounded slider with `−` and `+` controls in 100 DA steps. It updates the chosen total and the 80/20 commission preview immediately. This is a presentation convenience only: the backend recalculates the range and rejects an out-of-range offer.

The price service rejects an incompatible trip with `409 REFRIGERATED_VEHICLE_REQUIRED`, so a non-refrigerated vehicle can never submit a valid offer for cold-chain cargo.

Vehicle make is intentionally excluded from the pricing formula.

This formula is deterministic and understandable for the internship. A production system could replace the approximate distance with a road-routing provider and store pricing factors in an admin-managed configuration.

## 13. Offers and counteroffers

An approved driver sends an initial offer for a matching request. The backend verifies trip ownership, vehicle capacity, refrigeration compatibility, request availability, and the permitted price range.

The server calculates the commission split:

```text
Driver = 80%
YasGo  = 20%
```

The client cannot choose commission values.

Every counteroffer creates a new Offer document. The previous offer becomes `superseded`, and `respondsTo` links the new offer to the previous one.

Only the other participant can respond. The creator of the current offer cannot immediately respond to their own offer.

Offers expire after 24 hours. Expired offers remain as negotiation history but cannot be accepted, declined, or countered.

Accepting an offer:

1. Atomically claims the offer state with a conditional update.
2. Claims the delivery-request state with a conditional update.
3. Creates one Delivery.
4. Supersedes competing pending offers.
5. Notifies both participants.

Conditional updates and the unique Delivery request index prevent duplicate deliveries during concurrent requests.

## 14. Delivery lifecycle

```mermaid
stateDiagram-v2
    [*] --> accepted
    accepted --> picked_up
    picked_up --> in_transit
    in_transit --> arrived
    arrived --> delivered

    accepted --> cancelled
```

Only the assigned driver can update delivery status.

Cancellation is only permitted before pickup. Once goods are picked up, the delivery must proceed through the remaining statuses to completion.

Skipped transitions are rejected. For example, `accepted → delivered` is not allowed.

When a delivery reaches `delivered`, both participants' completed-delivery counters increase.

## 15. Tracking and arrival geofence

Tracking updates are accepted only while status is `picked_up` or `in_transit`.

Each update contains an exact coordinate, GPS accuracy, and device timestamp. The backend checks driver assignment, active tracking status, valid coordinates, reasonable accuracy, and a non-future timestamp.

The React frontend renders these coordinates using Leaflet and OpenStreetMap. Route previews show the pickup and destination markers. The live journey view adds a pulsing driver radar marker, the reported GPS-accuracy circle, and the destination arrival-radius circle.

The approved driver's browser starts a high-accuracy GPS watch automatically as soon as a delivery is `picked_up` or `in_transit`; there is no manual update button. It publishes the first position immediately, then sends meaningful movement after at least 5 seconds and 15 metres, plus a 15-second heartbeat while stationary. The sender receives `delivery.location.updated` through Socket.IO and the map moves immediately. A 15-second latest-location request remains only as a recovery path if a socket message is missed.

This is a professional foreground mobile-web experience. Mobile operating systems may suspend browser GPS after the app is backgrounded or the screen is locked. A production Uber-equivalent with guaranteed background tracking would require a native app (or native wrapper) with explicit background-location permission.

The arrival rule uses a circle around the exact destination point. A polygon is unnecessary because the requirement is simply "within N metres of this coordinate."

Default values:

```text
Arrival radius:       500 metres
Maximum location age: 5 minutes
Maximum GPS error:    100 metres
```

When the driver requests `status: arrived`, the backend checks:

1. Current status is `in_transit`.
2. A location exists.
3. The location is recent.
4. GPS accuracy is acceptable.
5. Distance to the destination is within the radius.

The frontend may disable the Arrived button, but the backend remains authoritative. Modifying frontend code cannot bypass the geofence.

`arrived` and `delivered` are separate:

- `arrived`: driver reached the destination area.
- `delivered`: merchandise was handed over.

## 16. Real-time communication

Socket.IO uses the same HTTP server as Express.

The client places the access token in the Socket.IO handshake. The server verifies the token, active account, and authentication version before accepting the connection.

Every connected socket automatically joins:

```text
account:{accountId}
```

Clients subscribe using resource IDs rather than arbitrary room names:

```text
delivery.subscribe
request.subscribe
delivery.unsubscribe
request.unsubscribe
```

The server checks delivery participation or request negotiation before joining the room.

Events include:

```text
offer.created
offer.countered
offer.updated
offer.expired
request.cancelled
delivery.created
delivery.status.updated
delivery.location.updated
delivery.arrival-eligibility.updated
request.match.created
request.cancelled
review.created
```

Socket events contain minimal changes. The client uses REST to load full current state.

### Push notifications

Socket.IO requires an open connection. If a driver has chosen to stay online but
the browser connection is suspended or closed, the server can use the Web Push
API to deliver the alert.

When a user creates a new delivery request, the server checks capacity and refrigeration compatibility. A fixed-route trip matches the requested destination. A trip with no arrival remains an open-destination trip and can match requests whose pickup wilaya is the driver's departure wilaya. Only drivers whose YasGo availability is online are selected. They receive `request.match.created` over an active socket and may also receive a Web Push alert when the browser connection is unavailable. A driver who presses **Confirm** on the offline dialog receives neither type of new-request alert.

The React driver workspace behaves like an incoming-job radar: it loads compatible requests for every active trip, deduplicates the same request across trips, sorts by pickup distance, refreshes from real-time events, and keeps a 15-second recovery poll. The driver can pass on a card locally or open the bounded price selector to send an offer. Publishing an arrival is never required.

Push subscriptions are stored in the `PushSubscription` collection. Invalid or expired subscriptions are automatically removed.

## 17. Reviews and profiles

Reviews are allowed only after delivery and only by the sender or assigned driver.

The backend determines the reviewed account:

```text
Sender reviews driver
Driver reviews sender
```

The client cannot review an unrelated account. MongoDB prevents more than one review by the same participant for one delivery.

After creating a review, the backend recalculates the reviewed account's average rating.

Public profiles contain safe information:

- Name and avatar.
- Role.
- Average rating.
- Completed deliveries.
- Driver-verification status.
- Safe vehicle summary.

They never expose licence, criminal-record, carte grise, password, or private-document information.

## 18. Administration and auditing

Admin routes require both authentication and the admin role.

Administrators can:

- List and inspect driver applications.
- Approve or reject applications.
- List accounts.
- Activate, deactivate, or block accounts.
- List deliveries.
- Read audit logs.

Blocking an account changes its status, increments `authVersion`, and revokes refresh sessions. Old access and refresh tokens stop working.

The admin cannot change their own status through the account-status endpoint, preventing accidental self-lockout.

Driver decisions and account-status changes automatically create AuditLog records.

## 19. Uploads and storage

The internship version stores files locally in `backend/uploads` by default.

Multer reads one multipart field named `file`. The backend validates purpose, MIME type, file size, and role.

Allowed images:

```text
JPEG | PNG | WebP
Maximum: 5 MB
```

Allowed private driver documents:

```text
JPEG | PNG | PDF
Maximum: 10 MB
```

Public purposes:

```text
avatar | vehicle_image | product_image
```

Private purposes:

```text
driver_license | criminal_record | vehicle_registration
```

Storage names are random UUIDs. The client cannot choose filesystem paths. The upload directory is ignored by Git.

## 20. Validation and errors

Zod validates request bodies before controllers execute.

Example:

```js
const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});
```

Validated values are placed in `req.validated.body`. Controllers use this rather than untrusted raw input.

Validation prevents invalid roles, IDs, coordinates, prices, statuses, years, and unexpected fields.

Controllers throw `ApiError` objects. Express 5 forwards async errors to the global error handler.

The standard error response is:

```json
{
  "success": false,
  "error": {
    "code": "DRIVER_NOT_APPROVED",
    "message": "Driver approval is required."
  }
}
```

The error handler also normalizes Mongoose errors, invalid IDs, duplicates, invalid JSON, and upload errors.

## 21. Rate limiting and security

Sensitive authentication endpoints have route-specific limits:

- Register.
- Login.
- Password reset.
- Token refresh.

Login and reset keys include normalized email and IP address. Development limits are higher so local testing is practical.

Other security measures include:

- Bcrypt password hashing.
- Short-lived access tokens.
- HTTP-only refresh cookies.
- Refresh-token hashing and reuse detection.
- Helmet HTTP headers.
- Configured CORS origin.
- Strict request validation.
- Role, ownership, and participation checks.
- Private file authorization.
- Server-calculated prices, commissions and reviewed account IDs.

## 22. Pagination

Collection endpoints accept `page` and `limit`.

Defaults:

```text
page  = 1
limit = 20
maximum limit = 100
```

Response shape:

```json
{
  "items": [],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 45,
    "pages": 3
  }
}
```

## 23. Environment configuration

The `.env` file configures:

- Node environment and port.
- MongoDB URI.
- Frontend origin.
- JWT secret and access-token lifetime.
- Refresh-token lifetime and cookie name.
- Bcrypt rounds.
- SMTP server and sender.
- Proxy and authentication rate limits.
- Upload directory.
- Offer expiration.
- Arrival radius.
- Tracking freshness and accuracy.
- VAPID keys and subject for Web Push notifications.
- Optional admin seed account.

Environment variables are strings. Numeric values are converted with `Number(...)`, and booleans are compared explicitly:

```js
Number(process.env.PORT || 5000);
process.env.SMTP_SECURE === "true";
```

The `.env` file is ignored by Git and must not be committed.

## 24. Seed system

`npm run seed`:

1. Upserts the wilaya catalogue.
2. Creates an admin if admin variables are configured.

Upsert means running the seed repeatedly updates existing records rather than creating duplicates.

The server also calls `seedWilayas` during normal startup.

## 25. Testing

The authentication tests cover:

- Registration and safe responses.
- Login and protected routes.
- Refresh rotation and reuse detection.
- Password changes and token invalidation.
- Registration-role and phone validation.
- Avatar ownership.
- Forgotten-password account privacy.

The marketplace test covers the full business journey:

```text
Register accounts
  → upload documents
  → create vehicle
  → submit application
  → admin approval
  → create delivery request
  → publish driver trip
  → calculate price
  → initial offer
  → counteroffer
  → acceptance
  → delivery creation
  → pickup and transit
  → reject arrival outside geofence
  → accept location inside geofence
  → deliver merchandise
  → review driver
  → update public rating
```

The tests also verify all 69 seeded wilayas.

Run tests with:

```bash
npm test
```

Current verified result:

```text
2 test files passed
9 tests passed
0 tests failed
```

## 26. Important internship simplifications

The project intentionally stays simple:

- Local file storage instead of S3 or another cloud provider.
- Haversine distance with a road factor instead of a paid routing API.
- Conditional updates and unique indexes instead of distributed workflow infrastructure.
- In-memory rate limiting instead of Redis.
- No payment gateway.
- No SMS verification.
- Registration email verification is deferred.
- The React frontend is an internship demonstration rather than a production application.
- Vehicle make is excluded from the pricing formula.
- Cancellation after pickup is not permitted.

These are reasonable for a non-production internship demonstration. They should be revisited before a real deployment.

## 27. Running the backend

From the backend directory:

```bash
npm install
npm run seed
npm run dev
```

Before seeding, configure MongoDB and optional admin values in `.env`. Configure SMTP values if password-reset emails must actually be delivered.

Useful commands:

```text
npm run dev        Start with Nodemon
npm start          Start normally
npm run seed       Seed wilayas and optional admin
npm test           Run integration tests
npm run test:watch Run tests in watch mode
```

The API base URL is:

```text
http://localhost:5000/api/v1
```

Public health check:

```http
GET /api/v1/health
```

For complete endpoint request and response examples, see `docs/API_ENDPOINTS.md`.

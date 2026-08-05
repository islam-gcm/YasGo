# YasGo — product and engineering documentation

**Document status:** Current implementation brief
**Review date:** 5 August 2026
**Web app:** <https://yas-go.vercel.app>
**API:** <https://yasgo.onrender.com>
**API contract:** [`../openapi.yaml`](../openapi.yaml)

This document is the practical description of YasGo today. It intentionally
uses the vocabulary visible in the product—request, trip, offer, delivery,
driver application—so it can be read by a product reviewer and by an engineer
without switching between two different descriptions of the system.

## 1. What YasGo does

YasGo connects people who need to move goods between Algerian wilayas with
approved drivers already travelling a compatible route. The customer describes
the shipment and its landmarks. A driver publishes a route using service areas,
the matching service ranks compatible requests, and the participants agree on a
price inside a shared offer workspace. Once accepted, the system creates one
delivery record and follows it through pickup, transit, arrival, and delivery.

The experience is deliberately mobile-first: large touch targets, short forms,
progressive disclosure, live status, and no dependency on a desktop-only flow.

## 2. Product principles

1. **Keep the decision in context.** Offers and counteroffers open in an
   isolated workspace instead of sending either participant through a chain of
   pages.
2. **Make the important state visible.** An accepted offer is final for both
   participants; expired, declined, and superseded offers are not actionable.
3. **Ask for the minimum accurate location.** Customers provide a pickup
   landmark and may use current location for pickup only. Drivers publish a
   wilaya-to-wilaya service area rather than pretending to know an exact pickup
   address.
4. **Protect commercial information.** Customers see the total offer. The
   driver and admin see the driver/YasGo split.
5. **Fail at the field that needs attention.** Validation errors are returned as
   field-level details and rendered beside the affected control.

## 3. Roles and responsibilities

| Role | Main responsibilities |
|---|---|
| Customer (`user`) | Create and edit delivery requests, review offers, counter or accept, track deliveries, and review the driver. |
| Driver (`driver`) | Complete identity and vehicle review, go online, publish service-area trips, match loads, negotiate, transport, and review the customer. |
| Admin (`admin`) | Review driver applications and documents, request clearer uploads, manage account status, monitor deliveries, and inspect audit history. |

### Presentation fixtures

The following are synthetic examples for screenshots, API examples, and a live
demo. They are not credentials:

| Name | Email | Algerian mobile |
|---|---|---|
| Islam Gacem | `islam.gacem@gmail.com` | `+213555123456` |
| Haithem Belharche | `haithem.belharche@gmail.com` | `+213661234567` |
| Djelloul | `djelloul@gmail.com` | `+213770345678` |
| Achour | `achour@gmail.com` | `+213667567890` |
| Youcef | `youcef@gmail.com` | `+213560456789` |
| Abderrezaq | `abderrezaq@gmail.com` | `+213698678901` |

## 4. Core journeys

### Customer: request to delivery

1. Sign in or create a customer account.
2. Add pickup and destination as `wilaya, landmark`.
3. Use current location only for pickup; the app resolves the current wilaya
   and keeps the landmark editable.
4. Add category, description, weight, dimensions, refrigeration requirement,
   and an optional image.
5. Select **now** or a future date. A now request is visible to matching
   drivers for 30 minutes. A scheduled request is public as soon as it is
   submitted, while its preferred date remains part of matching compatibility.
6. Review the summary and confirm publication.
7. Open the offers workspace when a driver responds. Use the bounded price
   slider to counter or accept.
8. Track the assigned driver after pickup and review the delivery after
   completion.

### Driver: setup to matched load

1. Create a driver account.
2. Add a vehicle and upload the registration document.
3. Complete the licence and criminal-record application. The final screen is a
   confirmation summary before submission.
4. If an administrator needs a clearer upload, the application returns to
   `changes_requested` with the requested document names and review note.
5. After approval, go online with a location permission check.
6. Publish a trip using a starting wilaya and optional destination wilaya.
7. Review matching requests ranked by pickup distance. The ranking uses fresh
   driver location when available and the trip-area center otherwise.
8. Calculate the server-authoritative price range, move the price slider, and
   send an offer without leaving the trip context.

### Negotiation: one shared workspace

The offer workspace is the same interaction surface for both roles. It shows
the current offer, history, expiry, and the actions allowed by turn. The
customer sees the total. The driver sees the total plus the driver/YasGo split.
When an offer is accepted, every pending competing offer is closed, the request
becomes accepted, and one delivery is created. Neither participant can counter
that accepted offer again.

### Delivery execution

The driver advances the delivery through:

```text
accepted → picked_up → in_transit → arrived → delivered
```

Cancellation is allowed before pickup under the server’s transition rules. Once
the driver marks a delivery as picked up, the browser starts continuous GPS
sharing. The arrival action is guarded by a fresh, accurate location inside the
configured destination radius; a straight line is never presented as a road
route—the map uses OSRM driving geometry when route data is available.

### Admin review

The admin view keeps each application decision explicit. An administrator can
approve, reject, or request a clearer copy of one or more documents. The review
note and requested document keys are stored with the application and the driver
receives a status update.

## 5. Technical architecture

The active application has two deployable services:

- **Web:** React 19, TypeScript, Vite, React Router, Framer Motion, Leaflet,
  Socket.IO client.
- **API:** Express 5, Mongoose, MongoDB, Socket.IO, Zod validation, Helmet,
  CORS, rate limiters, Web Push, OSRM routing, and an HTTPS transactional email
  provider.

The API is organized as route modules → middleware → controllers → services →
Mongoose models. Business rules live in services and controllers, not in the
React screens. The web app keeps a small API client, a single auth context, a
role-aware shell, and reusable request/offer/delivery surfaces.

The current architecture diagrams are in
[`ARCHITECTURE.md`](ARCHITECTURE.md). Editable Draw.io source remains in
[`../io`](../io).

## 6. API contract

The canonical REST prefix is `/api/v1`. The importable OpenAPI contract is
[`../openapi.yaml`](../openapi.yaml), and the human endpoint reference is
[`../docs/API_ENDPOINTS.md`](../docs/API_ENDPOINTS.md).

### Resource groups

| Group | Responsibility |
|---|---|
| Auth | Registration, login, refresh, logout, profile, password reset. |
| Profiles | Public profile and review summaries. |
| Uploads | Avatar, vehicle, package, and driver-document files. |
| Vehicles and applications | Driver supply onboarding and review. |
| Delivery requests | Customer shipment lifecycle and matching visibility. |
| Driver trips | Service-area supply, trip lifecycle, and matches. |
| Offers | Initial offers, price ranges, counters, decisions, and history. |
| Deliveries | State transitions, tracking history, arrival eligibility, reviews. |
| Push and routing | VAPID registration and road-following route geometry. |
| Admin | Applications, accounts, deliveries, and audit logs. |

### Response conventions

Success responses use `{ success: true, data: ... }`. Collection endpoints use
`data.items` and `data.pagination`. Errors use:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [
      { "field": "pickup.address", "message": "Enter a street or landmark." }
    ]
  }
}
```

Validation is strict. Unknown fields are rejected. Identifiers are MongoDB
ObjectIds, coordinates are GeoJSON `[longitude, latitude]`, and Algerian mobile
numbers use `+213` followed by a `5`, `6`, or `7` prefix and eight digits.

## 7. Authentication and security

- Login returns a short-lived access token; the web client keeps it in memory.
- A rotating, opaque refresh token is stored in an HTTP-only cookie. MongoDB
  stores hashes, not raw refresh tokens.
- Refresh-token reuse revokes the session family.
- Password changes and password resets revoke refresh sessions.
- Password-reset responses are intentionally generic to avoid account
  enumeration.
- Helmet, CORS with explicit client origins, strict Zod validation, upload
  limits, and route-specific rate limits are enabled.
- Private driver documents are owner/admin scoped; public profile reads never
  expose licence, criminal-record, or carte-grise values.
- Commission fields are serialized only for drivers and admins.

## 8. Notifications and integrations

- **Email:** Brevo HTTPS API is the recommended Render Free provider. A verified
  sender address is configured with `EMAIL_PROVIDER=brevo`; SMTP variables are
  not required on Render Free.
- **Push:** Web Push uses a stable VAPID key pair. The browser obtains the
  public key, saves a subscription, and the API sends account notifications.
- **Routing:** OSRM supplies road-following geometry, distance, and duration.
  Leaflet renders the route; it is not a routing engine by itself.
- **Realtime:** Socket.IO delivers negotiation, matching, delivery, tracking,
  approval, and review events to authorized account/resource rooms.

## 9. Environment contract

Names only are listed here. Secret values belong in Render/Vercel environment
settings or an ignored local `.env` file.

### API essentials

```text
NODE_ENV
PORT
MONGODB_URI
CLIENT_ORIGIN
ACCESS_TOKEN_SECRET
ACCESS_TOKEN_TTL
REFRESH_TOKEN_TTL_DAYS
REFRESH_COOKIE_NAME
REFRESH_COOKIE_SAME_SITE
TRUST_PROXY
```

### Email, push, and routing

```text
EMAIL_PROVIDER
BREVO_API_KEY
EMAIL_FROM
VAPID_PUBLIC_KEY
VAPID_PRIVATE_KEY
VAPID_SUBJECT
OSRM_BASE_URL
```

Legacy SMTP and Resend variables are supported for local compatibility, but the
production Render service uses Brevo HTTPS. Do not commit any of these values.

### Matching and delivery controls

```text
MATCH_REQUEST_WAIT_MINUTES
MATCH_REQUEST_READY_GRACE_MINUTES
MATCH_REQUEST_FUTURE_WINDOW_HOURS
OFFER_TTL_HOURS
ARRIVAL_RADIUS_METERS
TRACKING_MAX_AGE_MINUTES
TRACKING_MAX_ACCURACY_METERS
UPLOAD_DIR
```

## 10. Deployment

### Vercel

The Vercel project builds `frontEnd`. Keep `VITE_API_URL=/api/v1` so the
browser uses the same-origin rewrite to Render, and configure the Socket.IO URL
only if a direct realtime origin is required by the deployment.

### Render

The Render service builds and starts `backend`, connects to MongoDB Atlas, seeds
wilayas, and exposes port `10000` in the hosted environment. The health check is
`/api/v1/health`. Free Render services can sleep and cannot send SMTP traffic;
Brevo’s HTTPS endpoint avoids that port restriction. Production should use a
non-sleeping service and durable object storage for uploaded files.

### Release smoke test

1. Open the health endpoint.
2. Create or use a test customer account.
3. Request a password reset and confirm the message in Brevo logs and the inbox.
4. Log in, create a request, and confirm the summary before publishing.
5. Sign in as an approved driver, publish a service-area trip, and verify a
   compatible request appears.
6. Send an offer, counter it, accept it, and confirm the offer is final for
   both sides.
7. Mark pickup and verify location updates and the arrival guard.
8. Review the delivery and inspect the admin audit trail.

## 11. Testing baseline

The repository uses three layers:

- Fast frontend tests for pricing controls and location helpers.
- Playwright journeys for customer, driver, admin, negotiation, uploads,
  matching recovery, location sharing, accessibility, and mobile layout.
- Backend integration/unit tests for authentication, marketplace behavior, and
  route calculations.

The release gate is: lint passes, the production build passes, unit/integration
tests pass, and the desktop/mobile Playwright workflow suite is green. The
supporting notes in `testing` are not part of the deployed runtime.

## 12. Known production follow-ups

These are intentionally visible rather than hidden in the demo narrative:

1. Move uploaded files from the Render ephemeral filesystem to object storage.
2. Run the API on a non-sleeping instance for consistent mobile wake-up time.
3. Add a custom sender domain when the product has one; the verified Gmail
   sender is a free early-stage solution, not the final brand identity.
4. Add background jobs for offer expiry and no-driver notifications if volume
   grows beyond request-time cleanup.
5. Add observability around email delivery, matching latency, route-provider
   failures, and location freshness.

## 13. Source-of-truth rules

- Runtime behavior: `frontEnd/src` and `backend/src`.
- API contract: `openapi.yaml`.
- Human API guide: this document's complete REST API reference and `docs/API_ENDPOINTS.md`.
- Architecture rationale: `presentation/ARCHITECTURE.md` and `io/*.drawio`.
- Product scope: `presentation/YASGO_PRD.md`.
- Brand source: `design` and `Yas-design`.

## 14. Complete REST API reference

This section embeds the complete REST endpoint reference so this document can
stand alone as the current YasGo product and engineering documentation. It
uses the same contract as [`../openapi.yaml`](../openapi.yaml). The dedicated
copy at [`../docs/API_ENDPOINTS.md`](../docs/API_ENDPOINTS.md) remains useful
when someone needs the API reference without the product and presentation
sections.

This document defines the REST API for the YasGo mobile-first web application. It follows the approved UML and MongoDB database design.

The importable Swagger source of truth is [`../openapi.yaml`](../openapi.yaml).

YasGo engineering team (synthetic presentation contacts): Islam Gacem (`islam.gacem@gmail.com`), Haithem Belharche (`haithem.belharche@gmail.com`), Djelloul (`djelloul@gmail.com`), Achour (`achour@gmail.com`), Youcef (`youcef@gmail.com`), and Abderrezaq (`abderrezaq@gmail.com`).

The API supports three roles:

- `user`: creates delivery requests, negotiates offers, tracks deliveries, and reviews drivers.
- `driver`: submits an application, manages vehicles and trips, sends offers, transports merchandise, and reviews users.
- `admin`: approves drivers, manages accounts, monitors deliveries, and reads the audit log.

### 1. API conventions

#### Base URL

```text
/api/v1
```

Example:

```text
GET /api/v1/wilayas
```

#### Content type

Requests and responses use JSON unless a route uploads a file.

```http
Content-Type: application/json
```

#### Authentication

Successful login returns a short-lived JWT access token and sets a rotating opaque refresh token in an `httpOnly` cookie.

- The React client keeps the access token in memory and sends it as `Authorization: Bearer <accessToken>`.
- The access token expires after 15 minutes and is never stored in `localStorage` or `sessionStorage`.
- The refresh token expires after 7 days, is never exposed to JavaScript, and is sent only to authentication routes.
- `POST /auth/refresh` rotates the refresh token and returns a new access token.
- MongoDB stores only refresh-token hashes. Reuse of an already-rotated token revokes that login/device session.

The API never returns:

- Password hashes.
- Raw refresh tokens or password-reset tokens.
- Another driver's licence number.
- Another driver's casier judiciaire number.
- Another driver's carte grise number.

#### Success response

```json
{
  "success": true,
  "data": {}
}
```

#### Collection response

```json
{
  "success": true,
  "data": {
    "items": [],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 42,
      "pages": 3
    }
  }
}
```

#### Error response

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Some submitted fields are invalid.",
    "details": [
      {
        "field": "email",
        "message": "A valid email is required."
      }
    ]
  }
}
```

#### Common status codes

| Status | Meaning |
|---|---|
| `200 OK` | Request completed successfully. |
| `201 Created` | A resource was created. |
| `204 No Content` | Resource was removed or deactivated successfully. |
| `400 Bad Request` | Request syntax or query parameters are invalid. |
| `401 Unauthorized` | The requester is not logged in. |
| `403 Forbidden` | The requester is logged in but lacks permission. |
| `404 Not Found` | The requested resource does not exist or is not visible to the requester. |
| `409 Conflict` | Duplicate data or an invalid state transition caused a conflict. |
| `422 Unprocessable Entity` | Submitted fields failed validation. |
| `429 Too Many Requests` | A rate limit was exceeded. |

#### Pagination

Collection endpoints accept:

| Parameter | Default | Description |
|---|---:|---|
| `page` | `1` | Page number. |
| `limit` | `20` | Items per page, maximum `100`. |

#### Coordinates

Locations use GeoJSON coordinate order:

```json
{
  "type": "Point",
  "coordinates": [3.0588, 36.7538]
}
```

The first value is longitude and the second is latitude.

### 2. Role and permission summary

| Feature | Public | User | Driver awaiting approval | Approved driver | Admin |
|---|:---:|:---:|:---:|:---:|:---:|
| Register and login | Yes | Yes | Yes | Yes | Yes |
| View wilayas | Yes | Yes | Yes | Yes | Yes |
| View public profiles and reviews | Yes | Yes | Yes | Yes | Yes |
| Upload allowed files | No | Yes | Yes | Yes | Yes |
| Create delivery requests | No | Yes | No | No | No |
| Manage own vehicles | No | No | Yes | Yes | No |
| Submit driver application | No | No | Yes | No | No |
| Change online/offline availability | No | No | No | Yes | No |
| Publish driver trips | No | No | No | Yes | No |
| Send initial offer | No | No | No | Yes | No |
| Counteroffer | No | Yes | No | Yes | No |
| Accept or decline offer | No | Yes | No | Yes | No |
| Update delivery status | No | No | No | Assigned driver | No |
| Publish tracking location | No | No | No | Assigned driver | No |
| Track delivery | No | Participating user | No | Assigned driver | Yes |
| Review participant | No | Completed delivery only | No | Completed delivery only | No |
| Approve drivers | No | No | No | No | Yes |
| View audit logs | No | No | No | No | Yes |

An unapproved driver can manage their own profile, vehicle, and application, but cannot publish trips or send offers.

### 3. Endpoint summary

#### Push notifications

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/push/vapid-public-key` | Public | Get the VAPID public key for push registration. |
| `POST` | `/push/subscribe` | Authenticated | Save a push subscription for the current account. |
| `DELETE` | `/push/subscribe` | Authenticated | Remove a push subscription. |

#### Authentication and account

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Register a user or driver account. |
| `POST` | `/auth/login` | Public | Log in and create a session. |
| `POST` | `/auth/refresh` | Refresh cookie | Rotate the refresh session and return a new access token. |
| `POST` | `/auth/logout` | Refresh cookie optional | Revoke and clear the current refresh session. |
| `GET` | `/auth/me` | Authenticated | Return the current account. |
| `PATCH` | `/auth/me` | Authenticated | Update the current account. |
| `PATCH` | `/auth/me/password` | Authenticated | Change the password using the current password. |
| `POST` | `/auth/forgot-password` | Public | Request a password-reset message. |
| `POST` | `/auth/reset-password` | Public | Set a new password using a reset token. |
| `GET` | `/profiles/:accountId` | Public | View a public user or driver profile. |
| `GET` | `/profiles/:accountId/reviews` | Public | View public reviews for an account. |

#### File uploads

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/uploads` | Authenticated | Upload one allowed image or driver document. |
| `GET` | `/uploads/:fileId` | According to file visibility | Read a stored file. |

#### Vehicles and driver approval

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/vehicles` | Driver | Create a vehicle. |
| `GET` | `/vehicles/me` | Driver | List the current driver's vehicles. |
| `GET` | `/vehicles/:vehicleId` | Owner or admin | View one vehicle. |
| `PATCH` | `/vehicles/:vehicleId` | Owner | Update a vehicle. |
| `DELETE` | `/vehicles/:vehicleId` | Owner | Deactivate a vehicle. |
| `POST` | `/driver-applications` | Driver | Submit a driver application. |
| `GET` | `/driver-applications/me` | Driver | View the current application. |
| `PATCH` | `/driver-applications/me` | Driver | Correct and resubmit an application. |
| `PATCH` | `/drivers/me/availability` | Approved driver | Go online or offline. |

#### Wilayas

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/wilayas` | Public | List all active Algerian wilayas. |
| `GET` | `/wilayas/:code` | Public | View one wilaya. |

#### Delivery requests

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/delivery-requests` | User | Create a delivery request. |
| `GET` | `/delivery-requests/me` | User | List the current user's requests. |
| `GET` | `/delivery-requests/:requestId` | Participant or admin | View one request. |
| `PATCH` | `/delivery-requests/:requestId` | Owner | Update an editable request. |
| `DELETE` | `/delivery-requests/:requestId` | Owner | Cancel a request before delivery begins. |

#### Driver trips, matching, and pricing

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/driver-trips` | Approved driver | Publish a trip. |
| `GET` | `/driver-trips/me` | Approved driver | List the current driver's trips. |
| `GET` | `/driver-trips/:tripId` | Owner or admin | View one trip. |
| `PATCH` | `/driver-trips/:tripId` | Owner | Update an active trip. |
| `DELETE` | `/driver-trips/:tripId` | Owner | Cancel an active trip. |
| `GET` | `/driver-trips/:tripId/matches` | Trip owner | View matching requests nearest to furthest. |
| `POST` | `/price-estimates` | Approved driver | Calculate the permitted price range. |

#### Offers and negotiation

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/delivery-requests/:requestId/offers` | Approved driver | Send the first offer. |
| `GET` | `/delivery-requests/:requestId/offers` | Participants or admin | View negotiation history. |
| `GET` | `/offers/me` | User or approved driver | List negotiations involving the current account. |
| `GET` | `/offers/:offerId` | Participants or admin | View one offer. |
| `GET` | `/offers/:offerId/price-range` | Offer participants | Read the current slider range for an actionable offer. |
| `POST` | `/offers/:offerId/counteroffers` | Other participant | Create a counteroffer. |
| `PATCH` | `/offers/:offerId` | Other participant | Accept or decline an offer. |

#### Deliveries and tracking

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/deliveries/me` | User or driver | List deliveries involving the current account. |
| `GET` | `/deliveries/:deliveryId` | Participants or admin | View one delivery. |
| `PATCH` | `/deliveries/:deliveryId` | Assigned driver | Advance delivery status (cancel before pickup only). |
| `POST` | `/deliveries/:deliveryId/location-updates` | Assigned driver | Publish a tracking coordinate. |
| `GET` | `/deliveries/:deliveryId/location-updates/latest` | Participants or admin | Get the latest position. |
| `GET` | `/deliveries/:deliveryId/location-updates` | Participants or admin | Get paginated tracking history. |

#### Reviews

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/deliveries/:deliveryId/reviews` | Delivery participant | Review the other participant. |

#### Administration

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/admin/driver-applications` | Admin | List driver applications. |
| `GET` | `/admin/driver-applications/:applicationId` | Admin | View an application and vehicle. |
| `PATCH` | `/admin/driver-applications/:applicationId` | Admin | Approve or reject an application. |
| `GET` | `/admin/accounts` | Admin | List user and driver accounts. |
| `PATCH` | `/admin/accounts/:accountId` | Admin | Activate or block an account. |
| `GET` | `/admin/deliveries` | Admin | List and inspect deliveries. |
| `GET` | `/admin/audit-logs` | Admin | List administrative audit events. |

### 4. Authentication and account endpoints

#### Register an account

```http
POST /api/v1/auth/register
```

Access: Public.

Request:

```json
{
  "fullName": "Islam Gacem",
  "email": "islam.gacem@gmail.com",
  "phone": "+213784243893",
  "password": "test2006",
  "accountType": "driver"
}
```

Rules:

- `accountType` can only be `user` or `driver`.
- A public caller can never register an `admin` account.
- Email and phone must be unique.
- Password is hashed before storage.
- A new driver is not approved automatically.

Response: `201 Created`.

```json
{
  "success": true,
  "data": {
    "account": {
      "id": "66a100000000000000000001",
      "fullName": "Islam Gacem",
      "email": "islam.gacem@gmail.com",
      "phone": "+213784243893",
      "role": "driver",
      "driverApprovalStatus": "not_submitted"
    }
  }
}
```

#### Log in

```http
POST /api/v1/auth/login
```

Access: Public.

Request:

```json
{
  "email": "islam.gacem@gmail.com",
  "password": "test2006"
}
```

Response: `200 OK`. The server returns the access token and sets the rotating refresh token as a secure HTTP-only cookie.

```json
{
  "success": true,
  "data": {
    "accessToken": "short-lived-jwt-access-token",
    "account": {
      "id": "66a100000000000000000001",
      "fullName": "Islam Gacem",
      "role": "driver"
    }
  }
}
```

Sensitive authentication endpoints should use stricter, development-friendly rate limits.

#### Refresh the access token

```http
POST /api/v1/auth/refresh
```

Access: Valid refresh-token cookie. The request has no JSON body.

The server atomically replaces the current refresh-token hash with the new hash, records the old hash as used, rotates the HTTP-only cookie, and returns a new 15-minute access token.

Each login/device is represented by one `RefreshSession` MongoDB document containing the account reference, family ID, current token hash, used token hashes, absolute expiration, revocation information, user agent, and IP address. Its `expiresAt` field uses a TTL index for cleanup.

Response: `200 OK`.

```json
{
  "success": true,
  "data": {
    "accessToken": "new-short-lived-jwt-access-token"
  }
}
```

If an already-rotated token is presented again, the server revokes that device session and returns `401 REFRESH_TOKEN_REUSED`. The React client must allow only one refresh request at a time and must require a new login after this error.

#### Log out

```http
POST /api/v1/auth/logout
```

Access: Refresh-token cookie when present. The operation is idempotent.

Response: `204 No Content`. The current refresh session is revoked and its cookie is cleared. React also removes its in-memory access token.

#### Get the current account

```http
GET /api/v1/auth/me
```

Access: Authenticated.

Response: `200 OK`.

```json
{
  "success": true,
  "data": {
    "account": {
      "id": "66a100000000000000000001",
      "fullName": "Islam Gacem",
      "email": "islam.gacem@gmail.com",
      "phone": "+213784243893",
      "avatarUrl": "https://api.yasgo.test/api/v1/uploads/66b100000000000000000001",
      "role": "driver",
      "status": "active",
      "driverApprovalStatus": "approved",
      "isOnline": true,
      "availabilityChangedAt": "2026-07-15T12:20:00.000Z",
      "averageRating": 4.7,
      "completedDeliveries": 18,
      "createdAt": "2026-07-01T10:00:00.000Z",
      "updatedAt": "2026-07-15T12:30:00.000Z"
    }
  }
}
```

For a normal user, `driverApprovalStatus`, `isOnline`, and `availabilityChangedAt` are `null`. The response never contains `passwordHash`, password-reset fields, authentication tokens, driver document numbers, or private document files.

#### Update the current account

```http
PATCH /api/v1/auth/me
```

Access: Authenticated.

Editable fields:

```json
{
  "fullName": "Islam Gacem",
  "phone": "+213784243893",
  "avatarFileId": "66b100000000000000000001"
}
```

The client cannot change `role`, rating, completed-delivery count, account status, or driver approval status.

#### Change the current password

```http
PATCH /api/v1/auth/me/password
```

Access: Authenticated.

Request:

```json
{
  "currentPassword": "test2006",
  "newPassword": "new-secure-password"
}
```

Rules:

- The current password must be correct.
- The new password must satisfy the same policy as registration and must differ from the current password.
- On success, the server updates `passwordChangedAt`, increments `authVersion`, revokes all refresh sessions, clears the refresh cookie, and requires the user to log in again.
- This route uses a strict account-aware rate limit.

Response: `204 No Content`.

#### Request a password reset

```http
POST /api/v1/auth/forgot-password
```

Access: Public.

Request:

```json
{
  "email": "islam.gacem@gmail.com"
}
```

The server creates a cryptographically random, one-time reset token, stores only its hash, gives it a 30-minute expiration, and sends the raw token through the configured email adapter.

Response: `202 Accepted` for both existing and unknown email addresses.

```json
{
  "success": true,
  "message": "If the account exists, password-reset instructions will be sent."
}
```

This route must be rate-limited by normalized email and IP address. SMTP credentials are read directly from `.env`, and the API response must never expose the token or reveal whether the account exists.

#### Reset a forgotten password

```http
POST /api/v1/auth/reset-password
```

Access: Public.

Request:

```json
{
  "token": "one-time-reset-token",
  "newPassword": "new-secure-password"
}
```

Rules:

- The server hashes the supplied token and compares it to the stored token hash.
- The token must exist, be unexpired, and be unused.
- After success, the token fields are cleared, `passwordChangedAt` and `authVersion` are updated, and all refresh sessions and existing access tokens are invalidated.
- Invalid or expired tokens return `400 INVALID_OR_EXPIRED_RESET_TOKEN`.

Response: `204 No Content`. The user logs in with the new password.

#### View a public profile

```http
GET /api/v1/profiles/:accountId
```

Access: Public.

Response:

```json
{
  "success": true,
  "data": {
    "profile": {
      "id": "66a100000000000000000001",
      "fullName": "Islam Gacem",
      "avatarUrl": "https://example.test/images/avatar.jpg",
      "role": "driver",
      "averageRating": 4.7,
      "completedDeliveries": 18,
      "isVerifiedDriver": true,
      "vehicleSummary": {
        "make": "Renault",
        "model": "Master",
        "year": 2021,
        "capacityKg": 1200,
        "hasRefrigeration": true
      }
    }
  }
}
```

### 5. File upload endpoints

YasGo stores file metadata in MongoDB and the actual file bytes in the File Storage component.

#### Upload a file

```http
POST /api/v1/uploads
Content-Type: multipart/form-data
```

Access: Authenticated.

Multipart fields:

| Field | Required | Description |
|---|:---:|---|
| `file` | Yes | The single file being uploaded. |
| `purpose` | Yes | One of `avatar`, `vehicle_image`, `product_image`, `driver_license`, `criminal_record`, or `vehicle_registration`. |

Rules:

- The server derives the MIME type, size, storage key, owner and visibility; it never trusts filenames or paths supplied by the client.
- Images allow JPEG, PNG or WebP up to 5 MB.
- Driver documents allow JPEG, PNG or PDF up to 10 MB.
- `avatar`, `vehicle_image`, and `product_image` are public for this internship version.
- `driver_license`, `criminal_record`, and `vehicle_registration` are private and readable only by the owner or an admin.
- A driver application may reference only files owned by its driver and having the correct purpose.

Response: `201 Created`.

```json
{
  "success": true,
  "data": {
    "file": {
      "id": "66b100000000000000000001",
      "purpose": "driver_license",
      "mimeType": "application/pdf",
      "sizeBytes": 428120,
      "visibility": "private",
      "url": "/api/v1/uploads/66b100000000000000000001",
      "createdAt": "2026-07-15T09:00:00.000Z"
    }
  }
}
```

#### Read a file

```http
GET /api/v1/uploads/:fileId
```

Access:

- Public files: Public.
- Private driver documents: File owner or admin.

The server returns the file content or redirects to a short-lived storage URL. A caller who is not allowed to read a private file receives `403 Forbidden`.

### 6. Vehicles and driver applications

#### Create a vehicle

```http
POST /api/v1/vehicles
```

Access: Driver.

Request:

```json
{
  "make": "Renault",
  "model": "Master",
  "year": 2021,
  "registrationNumber": "00123-116-16",
  "capacityKg": 1200,
  "capacityVolumeM3": 10.5,
  "hasRefrigeration": true,
  "carteGriseNumber": "CG-EXAMPLE-001",
  "vehicleRegistrationFileId": "66b100000000000000000003"
}
```

Rules:

- Capacity must be positive.
- Vehicle year cannot be in the future.
- Registration number must be unique.
- `hasRefrigeration` records whether the vehicle has working refrigeration equipment. It defaults to `false` when omitted.
- The vehicle-registration file must belong to the driver and have purpose `vehicle_registration`.
- Carte grise information is never returned in a public profile.

Response: `201 Created`.

#### Deactivate a vehicle

```http
DELETE /api/v1/vehicles/:vehicleId
```

Access: Vehicle owner.

Response: `204 No Content`.

This is an API-level deletion from the driver's active vehicle collection. Internally, MongoDB keeps the document and sets `isActive: false` so completed-trip history remains valid. A deactivated vehicle is excluded from normal active-vehicle results and cannot be selected for a new trip. A vehicle assigned to an active delivery cannot be deactivated.

#### Submit a driver application

```http
POST /api/v1/driver-applications
```

Access: Driver.

Request:

```json
{
  "vehicleId": "66a200000000000000000001",
  "licenceNumber": "DL-EXAMPLE-001",
  "licenceIssuedAt": "2022-04-15",
  "driverLicenseFileId": "66b100000000000000000001",
  "casierJudiciaireNumber": "CJ-EXAMPLE-001",
  "criminalRecordFileId": "66b100000000000000000002"
}
```

Rules:

- The vehicle must belong to the authenticated driver.
- The licence issuance date must be at least two years before the current date.
- Both private document files must belong to the driver and have the required upload purposes.
- Only one current application is allowed per driver.
- The server sets `status` to `pending`; the driver cannot submit `approved`.

Response: `201 Created`.

```json
{
  "success": true,
  "data": {
    "application": {
      "id": "66a300000000000000000001",
      "vehicleId": "66a200000000000000000001",
      "status": "pending",
      "submittedAt": "2026-07-15T10:00:00.000Z"
    }
  }
}
```

#### Correct an application

```http
PATCH /api/v1/driver-applications/me
```

Access: Driver.

The application may be corrected while it is `pending` or after it is `rejected`. Updating a rejected application returns it to `pending`.

### 7. Wilaya endpoints

#### List wilayas

```http
GET /api/v1/wilayas?search=alger
```

Access: Public.

Response:

```json
{
  "success": true,
  "data": [
    {
      "code": "16",
      "nameAr": "Ø§Ù„Ø¬Ø²Ø§Ø¦Ø±",
      "nameFr": "Alger",
      "center": {
        "type": "Point",
        "coordinates": [3.0588, 36.7538]
      }
    }
  ]
}
```

This catalogue contains all 69 Algerian wilayas defined by the 2026 territorial division.

### 8. Delivery request endpoints

#### Create a delivery request

```http
POST /api/v1/delivery-requests
```

Access: User.

Request:

```json
{
  "pickup": {
    "wilayaCode": "16",
    "address": "Alger Centre",
    "location": {
      "type": "Point",
      "coordinates": [3.0588, 36.7538]
    }
  },
  "destination": {
    "wilayaCode": "31",
    "address": "Oran Centre",
    "location": {
      "type": "Point",
      "coordinates": [-0.6417, 35.6971]
    }
  },
  "productDescription": "Five sealed boxes of clothing",
  "category": "merchandise",
  "weightKg": 200,
  "dimensions": {
    "lengthCm": 120,
    "widthCm": 80,
    "heightCm": 100
  },
  "requiresRefrigeration": true,
  "imageFileId": "66b100000000000000000004",
  "publicationMode": "now",
  "preferredDate": "2026-07-18T08:00:00.000Z"
}
```

`requiresRefrigeration` defaults to `false`. When it is `true`, only trips using refrigerated vehicles can match the request or calculate a price for it.

`publicationMode` controls matching availability, not whether the request is visible yet:

- `now`: published immediately and matchable for 30 minutes. If no driver engages during that window, `matchingStatus` becomes `no_drivers`.
- `scheduled`: also published immediately, while `preferredDate` remains the pickup-time target used for compatibility.

The pickup time may be the current minute or a future minute, never an earlier one. â€œUse my current locationâ€ applies only to pickup and the client derives its wilaya automatically. Labels are displayed as `wilaya, landmark â†’ wilaya, landmark`.

Response: `201 Created` with status `pending`.

#### List the current user's requests

```http
GET /api/v1/delivery-requests/me?status=negotiating&page=1&limit=20
```

Access: User.

Supported filters:

- `status`
- `pickupWilayaCode`
- `destinationWilayaCode`
- `fromDate`
- `toDate`
- `page`
- `limit`

#### Update a request

```http
PATCH /api/v1/delivery-requests/:requestId
```

Access: Request owner.

The request is editable only while its status is `pending` or `negotiating`. The owner cannot change its status directly to `accepted` or `delivered`.

#### Cancel a request

```http
DELETE /api/v1/delivery-requests/:requestId
```

Access: Request owner.

This is a soft cancellation. The document remains in MongoDB with status `cancelled`.

Cancellation is allowed only while the request is `pending` or `negotiating`. In one atomic operation, the server:

1. Changes the request status to `cancelled`.
2. Changes every pending offer for the request to `declined` with `closedReason: "request_cancelled"`.
3. Sets `closedAt` on those offers so they cannot be accepted or countered later.
4. Publishes `request.cancelled` to affected negotiation participants.

Once a request has an accepted offer and a Delivery exists, this endpoint returns `409 REQUEST_ALREADY_ACCEPTED`; delivery cancellation must follow the delivery-status rules instead.

### 9. Driver trip, matching, and pricing endpoints

#### Change driver availability

```http
PATCH /api/v1/drivers/me/availability
```

Access: Active, approved driver.

Request:

```json
{
  "isOnline": true,
  "location": {
    "type": "Point",
    "coordinates": [3.0588, 36.7538]
  }
}
```

`isOnline` is required and must be a boolean. When going online, the client may
send a current GeoJSON point for nearby-match ranking. The point is temporary,
is never returned in the public account payload, and is cleared when the driver
goes offline. Repeating the current value is safe. When the value changes, the
server records `availabilityChangedAt`.

Response: `200 OK`.

```json
{
  "success": true,
  "data": {
    "account": {
      "id": "66a100000000000000000001",
      "role": "driver",
      "status": "active",
      "driverApprovalStatus": "approved",
      "isOnline": true,
      "availabilityChangedAt": "2026-07-27T10:30:00.000Z"
    }
  }
}
```

The mobile web client requires geolocation permission before enabling the
online control. Going online is immediate and shows a loader while this request
is pending. Going offline first opens a confirmation with **Confirm** and
**Go back online** actions. A blocked or unapproved driver cannot use the
control.

Availability controls discovery, not an active delivery: an offline driver
keeps access to active deliveries but stops receiving new matching-request
notifications. The matching endpoint returns `409 DRIVER_OFFLINE` while the
driver is offline.

#### Publish a driver trip

```http
POST /api/v1/driver-trips
```

Access: Approved driver.

Request:

```json
{
  "vehicleId": "66a200000000000000000001",
  "departure": {
    "wilayaCode": "16"
  },
  "arrival": {
    "wilayaCode": "31"
  },
  "departureAt": "2026-07-18T08:00:00.000Z",
  "shift": "day"
}
```

`arrival` is optional. Drivers select service areas rather than exact addresses;
the server derives each area's canonical label and coordinates from the active
wilaya catalogue. The departure time may be the current minute or a future
minute. The selected vehicle must be active and belong to the authenticated
driver.
For rolling deployments, legacy trip clients may still include `address` and
`location` inside an area. Those values are accepted temporarily but ignored;
the server always stores canonical wilaya data.

#### View matching requests

```http
GET /api/v1/driver-trips/:tripId/matches?page=1&limit=20
```

Access: Online trip owner.

Results are limited to pickups in the trip's starting wilaya. When the trip has
an arrival, destination compatibility is also considered; otherwise the trip is
open-destination. Capacity and refrigeration are enforced. Immediate requests
remain eligible throughout their 30-minute publication window, while scheduled
requests use the configured departure-date compatibility window. Results are
ranked from the driver's fresh live location when available, otherwise from the
canonical departure-wilaya centre.

If the driver is offline, the endpoint returns:

```json
{
  "success": false,
  "error": {
    "code": "DRIVER_OFFLINE",
    "message": "Go online before receiving delivery requests."
  }
}
```

The mobile driver workspace calls this endpoint automatically for every active trip. It combines and deduplicates the results into an Uber-inspired incoming-request radar, refreshes immediately after `request.match.created` or `request.cancelled`, and uses a 15-second poll only as recovery. The endpoint remains available for explicitly browsing one trip. For an open-destination trip, requests may have any destination and are ranked by distance from the driver's departure.

Response item:

```json
{
  "requestId": "66a400000000000000000001",
  "pickupWilaya": "Alger",
  "destinationWilaya": "Oran",
  "pickupDistanceKm": 3.4,
  "tripDistanceKm": 414,
  "weightKg": 200,
  "requiresRefrigeration": true,
  "preferredDate": "2026-07-18T08:00:00.000Z"
}
```

#### Calculate a price estimate

```http
POST /api/v1/price-estimates
```

Access: Approved driver.

Request:

```json
{
  "requestId": "66a400000000000000000001",
  "tripId": "66a500000000000000000001"
}
```

The server calculates the estimate using:

- Vehicle capacity.
- Vehicle year.
- Trip distance in kilometres.
- Day or night shift.
- Refrigeration requirement. A cold-chain request uses a `1.15` factor.

If refrigeration is required but the selected trip uses a non-refrigerated vehicle, the API returns `409 REFRIGERATED_VEHICLE_REQUIRED`.

The frontend presents `minimum` and `maximum` as one bounded price slider. The driver can drag it or use the `âˆ’` and `+` buttons in 100 DA steps. The selected total and its 80% driver / 20% YasGo split update immediately; the backend still validates the final value as the source of truth.

Response:

```json
{
  "success": true,
  "data": {
    "estimate": {
      "currency": "DA",
      "minimum": 7000,
      "maximum": 9000,
      "factors": {
        "distanceKm": 414,
        "shift": "day",
        "vehicleYear": 2021,
        "capacityKg": 1200,
        "requiresRefrigeration": true,
        "vehicleHasRefrigeration": true,
        "refrigerationFactor": 1.15
      }
    }
  }
}
```

### 10. Offer and counteroffer endpoints

#### Send an initial offer

```http
POST /api/v1/delivery-requests/:requestId/offers
```

Access: Approved driver.

Request:

```json
{
  "tripId": "66a500000000000000000001",
  "amountDA": 8000
}
```

Rules:

- The trip must belong to the driver.
- The request must be available for negotiation.
- The amount must fall inside the current permitted range.
- The client does not submit `driverTakeDA` or `yasgoTakeDA`.
- The server calculates and stores the 80/20 split.
- The server sets `expiresAt` to 24 hours after creation; the client cannot choose the expiry.

Response: `201 Created`.

```json
{
  "success": true,
  "data": {
    "offer": {
      "id": "66a600000000000000000001",
      "requestId": "66a400000000000000000001",
      "tripId": "66a500000000000000000001",
      "driverId": "66a300000000000000000001",
      "senderId": "66a200000000000000000001",
      "createdById": "66a300000000000000000001",
      "amountDA": 8000,
      "driverTakeDA": 6400,
      "yasgoTakeDA": 1600,
      "status": "pending",
      "expiresAt": "2026-07-16T10:00:00.000Z"
    }
  }
}
```

#### Read the permitted offer range

```http
GET /api/v1/offers/:offerId/price-range
```

Access: The sender or assigned driver who is part of the offer.

The response is the same server-calculated range used when validating the
initial offer and counteroffers. It is safe for customers because it contains
only the total price range; commission split fields are never returned here.

```json
{
  "success": true,
  "data": {
    "priceRange": {
      "currency": "DA",
      "minimum": 7000,
      "maximum": 9000
    }
  }
}
```

#### Create a counteroffer

```http
POST /api/v1/offers/:offerId/counteroffers
```

Access: The other negotiation participant.

Request:

```json
{
  "amountDA": 7000
}
```

The original offer is not overwritten. The server creates a new Offer whose `respondsTo` field references the previous offer. In the same atomic operation, the previous pending offer becomes `superseded` and the new counteroffer becomes the only actionable offer in that negotiation chain. The new counteroffer receives its own 24-hour `expiresAt` value.

#### Accept or decline an offer

```http
PATCH /api/v1/offers/:offerId
```

Access: The other negotiation participant.

Accept:

```json
{
  "status": "accepted"
}
```

Decline:

```json
{
  "status": "declined",
  "closedReason": "participant_declined"
}
```

Only an unexpired `pending` offer can be accepted or declined. Accepting an offer:

1. Marks the selected offer as `accepted`.
2. Marks every competing pending offer for the request as `superseded` and sets `closedAt`.
3. Changes the request status to `accepted`.
4. Creates one Delivery.

These changes must be atomic so concurrent accept requests cannot create two deliveries.

Response when accepted:

```json
{
  "success": true,
  "data": {
    "offer": {
      "id": "66a600000000000000000003",
      "status": "accepted",
      "amountDA": 7500,
      "driverTakeDA": 6000,
      "yasgoTakeDA": 1500
    },
    "delivery": {
      "id": "66a700000000000000000001",
      "status": "accepted"
    }
  }
}
```

#### Offer expiration

Offers are retained as negotiation history; they are not deleted by a MongoDB TTL index.

Before returning or acting on offers, the server changes any `pending` offer whose `expiresAt` is in the past to `expired` and sets `closedAt`. An expired offer cannot be accepted, declined, or countered and returns `409 OFFER_EXPIRED` when an action is attempted.

If a delivery request has no accepted offer and no remaining pending offers after expiration, its status returns from `negotiating` to `pending`. A scheduled cleanup process may perform the same transition, but it is not required for the internship version.

### 11. Delivery and tracking endpoints

#### List the current account's deliveries

```http
GET /api/v1/deliveries/me?status=in_transit&page=1&limit=20
```

Access: User or driver.

The API returns only deliveries in which the current account is the sender or assigned driver.

#### View a delivery

```http
GET /api/v1/deliveries/:deliveryId
```

Access: Participating user, assigned driver, or admin.

After acceptance, the response can include the operational information needed by both parties:

- Public profile details.
- Vehicle summary.
- Pickup and destination.
- Accepted total for both participants. The 80/20 driver/YasGo split is returned only to drivers and admins, never to customers.
- Current delivery status.
- Latest tracking timestamp.

It must not expose licence, casier judiciaire, or carte grise numbers.

#### Update delivery status

```http
PATCH /api/v1/deliveries/:deliveryId
```

Access: Assigned driver.

Request:

```json
{
  "status": "picked_up"
}
```

Allowed transitions:

| Current status | Allowed next status |
|---|---|
| `accepted` | `picked_up`, `cancelled` |
| `picked_up` | `in_transit` |
| `in_transit` | `arrived` |
| `arrived` | `delivered` |
| `delivered` | None |
| `cancelled` | None |

Cancellation is only permitted before pickup. Once goods are picked up, the delivery must proceed through the remaining statuses to completion.

The server rejects skipped transitions such as `accepted` directly to `arrived` or `delivered`.

When the requested status is `arrived`, the server verifies that the latest driver location is recent, has acceptable GPS accuracy, and falls inside the circular destination geofence.

#### Publish a location update

```http
POST /api/v1/deliveries/:deliveryId/location-updates
```

Access: Assigned driver.

Request:

```json
{
  "location": {
    "type": "Point",
    "coordinates": [2.8001, 36.6502]
  },
  "accuracyMeters": 24,
  "recordedAt": "2026-07-18T09:20:00.000Z"
}
```

Tracking updates are accepted only while the delivery is `picked_up` or `in_transit`.

The mobile web client displays tracking with Leaflet and OpenStreetMap tiles. It draws pickup and destination markers, a pulsing live-driver radar marker, the GPS-accuracy circle, and the configured circular arrival geofence.

The assigned driver's client starts `watchPosition` automatically for `picked_up` and `in_transit` deliveries. It sends the first point immediately, meaningful movement after at least 5 seconds and 15 metres, and a stationary heartbeat every 15 seconds. There is no manual location-update action. Participants receive each accepted point through `delivery.location.updated`; a 15-second `latest` request is a recovery fallback only. Map rendering is a frontend concern; authorization and arrival eligibility remain server-controlled.

Because mobile browsers can suspend background work, guaranteed tracking with the screen locked is outside the web MVP and would require a native background-location capability.

#### Get the latest location

```http
GET /api/v1/deliveries/:deliveryId/location-updates/latest
```

Access: Participating user, assigned driver, or admin.

Response:

```json
{
  "success": true,
  "data": {
    "location": {
      "type": "Point",
      "coordinates": [2.8001, 36.6502]
    },
    "accuracyMeters": 24,
    "recordedAt": "2026-07-18T09:20:00.000Z",
    "isStale": false,
    "arrivalEligibility": {
      "canMarkArrived": true,
      "distanceMeters": 180,
      "radiusMeters": 500,
      "reason": null
    }
  }
}
```

#### Arrival geofence rule

The `Arrived` button is controlled by a circular geofence around the exact destination pin. The internship design uses a default radius of `500` metres.

The frontend may display or disable the button, but the backend remains authoritative. When the assigned driver requests `status: arrived`, the server checks:

1. The current delivery status is `in_transit`.
2. The latest location belongs to the assigned driver and delivery.
3. The location timestamp is recent.
4. `accuracyMeters` is acceptable.
5. The calculated distance to the exact destination pin is less than or equal to `arrivalRadiusMeters`.

Example request:

```json
{
  "status": "arrived"
}
```

If the driver is outside the radius, the server returns `409 Conflict`:

```json
{
  "success": false,
  "error": {
    "code": "ARRIVAL_GEOFENCE_NOT_REACHED",
    "message": "Move closer to the destination before marking the delivery as arrived.",
    "details": {
      "distanceMeters": 1240,
      "radiusMeters": 500
    }
  }
}
```

`arrived` means the driver reached the destination area. It does not mean the merchandise was handed over. The driver can change the delivery to `delivered` only after the handoff.

### 12. Review endpoints

#### Review the other participant

```http
POST /api/v1/deliveries/:deliveryId/reviews
```

Access: Delivery participant.

Request:

```json
{
  "rating": 5,
  "comment": "The merchandise arrived safely and on time."
}
```

Rules:

- Delivery status must be `delivered`.
- Rating must be an integer from `1` to `5`.
- A participant can submit only one review per delivery.
- The reviewed account is determined by the server.
- The server recalculates the reviewed account's average rating.

Response: `201 Created`.

### 13. Admin endpoints

#### List driver applications

```http
GET /api/v1/admin/driver-applications?status=pending&page=1&limit=20
```

Access: Admin.

Supported filters:

- `status`
- `submittedFrom`
- `submittedTo`
- `search`
- `page`
- `limit`

#### Review an application

```http
PATCH /api/v1/admin/driver-applications/:applicationId
```

Access: Admin.

Approve:

```json
{
  "status": "approved",
  "decisionNote": "Licence and vehicle information verified."
}
```

Reject:

```json
{
  "status": "rejected",
  "decisionNote": "The licence does not satisfy the two-year requirement."
}
```

Request clearer files:

```json
{
  "status": "changes_requested",
  "decisionNote": "Please upload a sharper licence photo.",
  "requestedDocuments": ["driver_license"]
}
```

The server records `reviewedBy`, `reviewedAt`, requested document types, and an AuditLog entry. Approval also sends the driver a one-time `driver.approved` welcome event and Web Push notification.

#### List accounts

```http
GET /api/v1/admin/accounts?role=driver&status=active&page=1&limit=20
```

Access: Admin.

#### Change account status

```http
PATCH /api/v1/admin/accounts/:accountId
```

Access: Admin.

Request:

```json
{
  "status": "blocked",
  "reason": "Administrative suspension."
}
```

The admin cannot modify passwords through this endpoint.

#### List deliveries

```http
GET /api/v1/admin/deliveries?status=in_transit&page=1&limit=20
```

Access: Admin.

Supported filters:

- `status`
- `driverId`
- `senderId`
- `pickupWilayaCode`
- `destinationWilayaCode`
- `fromDate`
- `toDate`

#### Read the audit log

```http
GET /api/v1/admin/audit-logs?action=DRIVER_APPROVED&page=1&limit=20
```

Access: Admin.

Supported filters:

- `actorId`
- `action`
- `targetModel`
- `targetId`
- `fromDate`
- `toDate`

Audit entries are created automatically. There is no public endpoint for creating, changing, or deleting them.

### 14. Resource status values

#### Driver application

```text
pending | approved | changes_requested | rejected
```

#### Driver trip

```text
active | closed | cancelled
```

#### Delivery request

```text
pending | negotiating | accepted | cancelled
```

#### Offer

```text
pending | accepted | declined | superseded | expired
```

`closedReason` is optional and currently supports `participant_declined` and `request_cancelled`. `closedAt` records when an offer entered a terminal state.

#### Delivery

```text
accepted | picked_up | in_transit | arrived | delivered | cancelled
```

#### Account

```text
active | inactive | blocked
```

### 15. Push notification endpoints

Push notifications allow a driver who has chosen to remain online to receive
alerts about new matching delivery requests even when the browser tab is
closed. A driver whose availability is offline does not receive new-request
push notifications.

#### Get the VAPID public key

```http
GET /api/v1/push/vapid-public-key
```

Access: Public.

Response: `200 OK`.

```json
{
  "success": true,
  "data": {
    "vapidPublicKey": "BEl62iUYgUivxIkv69yViEuiBIa-..."
  }
}
```

Returns `503` if VAPID keys are not configured on the server.

#### Save a push subscription

```http
POST /api/v1/push/subscribe
```

Access: Authenticated.

Request:

```json
{
  "endpoint": "https://fcm.googleapis.com/fcm/send/...",
  "keys": {
    "p256dh": "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_...",
    "auth": "tBHItJI5svbpC7v..."
  }
}
```

Response: `201 Created`.

If the same endpoint already exists, it is updated with the current user.

#### Remove a push subscription

```http
DELETE /api/v1/push/subscribe
```

Access: Authenticated.

Request body contains the same `endpoint` and `keys` fields.

Response: `204 No Content`.

#### When are push notifications sent?

When a user creates a delivery request, the server first checks active trips for vehicle capacity and refrigeration compatibility. A fixed-route trip must match the request destination. A trip without an arrival is deliberately open-destination and matches requests that start in its departure wilaya. Each matching driver receives an in-app `request.match.created` event and, when configured, a Web Push notification containing the request summary.

### 16. Real-time connection and events

REST endpoints create or update the data. A real-time channel informs the frontend immediately.

#### Connection

| Setting | Value |
|---|---|
| Protocol | Socket.IO using WebSocket with HTTP long-polling fallback |
| Development URL | `https://api.yasgo.test` |
| Socket.IO path | `/socket.io` |
| Authentication | The current access token in the Socket.IO handshake `auth` payload |

The server verifies the access token and rejects unauthenticated connections. After authentication it automatically joins the socket to `account:{accountId}`; the client never supplies this room name. When the access token expires, React refreshes it through REST and reconnects Socket.IO with the new token.

#### Authorized subscriptions

The client requests subscriptions using resource IDs rather than arbitrary room names:

```text
delivery.subscribe { deliveryId }
request.subscribe  { requestId }
delivery.unsubscribe { deliveryId }
request.unsubscribe  { requestId }
```

Before joining a room, the server performs the same participation and role checks used by the REST API:

- `delivery:{deliveryId}`: assigned driver, participating user, or admin.
- `request:{requestId}`: request owner, a driver already negotiating on that request, or admin.

A successful subscription acknowledgement contains `{ success: true }`. A rejected subscription contains `{ success: false, error: { code, message } }` and does not reveal whether an inaccessible resource exists.

After reconnection, the account room is restored automatically. The client must resubscribe to any currently open request or delivery screens. Knowing a resource ID alone never grants access.

#### Server events

| Event | Sent to | Purpose |
|---|---|---|
| `offer.created` | Request owner | A driver sent an offer. |
| `offer.countered` | Other participant | A counteroffer was created. |
| `offer.updated` | Both participants | An offer was accepted, declined, superseded, or expired. |
| `offer.expired` | Both participants | The current actionable offer expired. |
| `request.match.created` | Matching drivers | A new request matches a fixed or open-destination active trip. |
| `request.cancelled` | Negotiating drivers | The request owner cancelled the request. |
| `delivery.created` | Both participants | Negotiation produced a delivery. |
| `delivery.status.updated` | Both participants | Pickup, transit, delivery, or cancellation status changed. |
| `delivery.location.updated` | Participating user | Driver location changed. |
| `delivery.arrival-eligibility.updated` | Assigned driver | The Arrived button became enabled or disabled. |
| `driver.approved` | Newly approved driver | One-time welcome message confirming that trips and delivery requests are now available. |
| `review.created` | Reviewed account | A review was submitted. |
| `request.match` | Matching drivers (Web Push payload type) | Offline notification for a new compatible request. |

Event payloads contain the resource ID and the minimal changed fields. The frontend obtains full current state from the corresponding REST endpoint when necessary. The server may also emit `subscription.error` when a subscription becomes invalid because the account is blocked or no longer participates in the resource.

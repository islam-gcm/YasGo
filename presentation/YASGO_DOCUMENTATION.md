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
- Human API guide: `docs/API_ENDPOINTS.md`.
- Architecture rationale: `presentation/ARCHITECTURE.md` and `io/*.drawio`.
- Product scope: `presentation/YASGO_PRD.md`.
- Brand source: `design` and `Yas-design`.

# YasGo: project, engineering, and presentation guide

**Status:** Current implementation guide  
**Product:** YasGo  
**Market:** Algeria  
**Platform:** Mobile-first web application  
**Web:** <https://yas-go.vercel.app>  
**API:** <https://yasgo.onrender.com>

This document is written for someone who needs to understand YasGo quickly,
explain the engineering decisions with confidence, and run a clean product
demonstration. It describes the active code in `frontEnd` and `backend`. The
old `testing/legacy-frontEnd2` tree is retained for reference only.

For deep reference, use the source-of-truth documents linked at the end of this
file. This guide is the shorter narrative: what the product does, how the
system works, what has been tested, and how to present it without turning the
demo into a code tour.

## 1. The one-minute explanation

YasGo is a marketplace for moving goods between Algerian wilayas. A customer
publishes a shipment with a pickup landmark, destination landmark, timing, and
capacity requirements. An approved driver publishes a route and service area.
YasGo matches compatible supply and demand, then gives both participants one
shared workspace to agree on a price. After acceptance, the negotiation becomes
one delivery record with status updates, road-following routing, and live driver
location after pickup.

The product is intentionally mobile-first. The web app uses short forms,
large touch targets, progressive disclosure, and clear status language. The
technical design keeps the customer flow simple while enforcing the important
rules on the server.

## 2. The problem and the product answer

### The problem

Inter-wilaya delivery is often coordinated through calls and informal messages.
That leaves four gaps:

- the customer cannot easily find a suitable driver;
- the driver cannot discover loads along a route;
- price negotiation is difficult to track;
- neither side has a reliable shared delivery status.

### The YasGo answer

| Need | YasGo behavior |
|---|---|
| Find supply | Match requests to approved drivers and active service-area trips. |
| Describe a shipment | Use `wilaya, landmark` locations plus weight, category, timing, and requirements. |
| Agree on a price | Keep offers and counteroffers in one workspace with a bounded slider. |
| Reduce trust risk | Show names, ratings, and the driver's public vehicle profile before a decision. |
| Follow the handoff | Move the delivery through accepted, picked up, in transit, arrived, and delivered. |
| Keep decisions accountable | Store driver review decisions, audit entries, and field-specific errors. |

The positioning line for a presentation is:

> YasGo turns a scattered delivery conversation into one visible workflow: match,
> agree, move, and confirm.

## 3. Who uses it

### Customer

The customer creates a request, chooses a pickup and destination, reviews
compatible offers, negotiates or accepts, tracks the delivery, and reviews the
driver after completion. The customer sees the total price, not the internal
driver/YasGo commission split.

### Driver

The driver creates an account, completes document review, adds a vehicle, goes
online, publishes a route or service area, responds to compatible requests,
negotiates, transports the goods, and reviews the customer. The driver sees the
total and the internal commission breakdown.

### Admin

The admin approves or rejects driver applications, can request a clearer copy
of a specific document, manages account status, monitors deliveries, and reads
the audit trail. Admin actions are intentionally separate from participant
actions.

Synthetic people used in presentation examples are not credentials:

| Name | Example email | Example phone |
|---|---|---|
| Islam Gacem | `islam.gacem@gmail.com` | `+213555123456` |
| Haithem Belharche | `haithem.belharche@gmail.com` | `+213661234567` |
| Djelloul | `djelloul@gmail.com` | `+213770345678` |
| Achour | `achour@gmail.com` | `+213667567890` |
| Youcef | `youcef@gmail.com` | `+213560456789` |
| Abderrezaq | `abderrezaq@gmail.com` | `+213698678901` |

## 4. The main product journeys

### Customer: request to delivery

1. Register with the fixed Algerian `+213` prefix. The user enters the nine
   local digits; the API receives the complete canonical number.
2. Add pickup and destination as `wilaya, landmark`.
3. Use current location for pickup only. The browser resolves the current
   wilaya, while the landmark remains editable for accuracy.
4. Add the shipment description, category, weight, dimensions, and optional
   refrigeration or image requirements.
5. Choose **now** or a future date. A now request is open for matching for 30
   minutes. A future request becomes public as soon as the customer submits it;
   its preferred date remains part of compatibility.
6. Review the summary and confirm publication.
7. Open the offers area. Multiple drivers appear as tabs, and each participant
   can open the other's public profile. A newer offer bars the previous price;
   an accepted offer is final for both sides.
8. Track the delivery through pickup, transit, arrival, and completion.

### Driver: setup to matched load

1. Register as a driver.
2. Add a vehicle and upload the required registration document.
3. Complete the licence and criminal-record application. Before submission,
   the app shows a confirmation summary.
4. If a file is unclear, the admin marks the application
   `changes_requested`, selects the document to replace, and adds a review
   note. The driver sees exactly what must be uploaded again.
5. After approval, the driver goes online and publishes a trip using service
   areas. An exact customer pickup address is not required for the driver trip.
6. Matching ranks compatible requests using wilaya, capacity, refrigeration,
   timing, and pickup distance. Fresh driver location is preferred; the trip
   area center is the fallback.
7. The driver sends an offer from the trip context, adjusts the server-bounded
   price slider, and negotiates without navigating away.

### Negotiation: one shared workspace

The offer workspace is deliberately isolated from the rest of the app. It keeps
the current offer, prior prices, participant details, ratings, vehicle summary,
expiry, and allowed actions together. This prevents the common failure mode of
losing the negotiation when switching between a request page and a trip page.

The server controls whose turn it is and which actions are legal. When an offer
is accepted, the API closes competing pending offers, marks the request as
accepted, creates one delivery, and broadcasts the result to both participants.
The UI disables counteroffers on an accepted thread rather than merely hiding
the button.

### Delivery execution

The delivery state is:

```text
accepted -> picked_up -> in_transit -> arrived -> delivered
```

When the driver marks the delivery as picked up, the browser starts live
location sharing. The customer receives location updates through the realtime
channel. The arrival action is guarded by fresh GPS, acceptable accuracy, and a
destination radius on the server. Leaflet displays the map; OSRM supplies
road-following geometry, distance, and duration.

## 5. System architecture

YasGo has two active deployable services and one database:

```mermaid
flowchart LR
  Customer[Customer mobile browser] --> Web[Vercel React app]
  Driver[Driver mobile browser] --> Web
  Admin[Admin browser] --> Web
  Web -->|REST and refresh cookie| API[Render Express API]
  Web -->|Socket.IO| API
  API --> DB[(MongoDB Atlas)]
  API --> OSRM[OSRM road routing]
  API --> Mail[Brevo HTTPS email]
  API --> Push[Web Push / VAPID]
```

### Frontend container

- React 19 with TypeScript and Vite.
- React Router for public, authenticated, role-aware, and admin routes.
- `AuthContext` restores the session and keeps the short-lived access token in
  memory.
- `api.ts` centralizes request, timeout, refresh, and error behavior.
- Reusable components cover fields, upload controls, maps, public profiles,
  offer tabs, the negotiation workspace, and delivery status.
- Leaflet renders maps. OSRM geometry is requested through the API so the
  client never treats a straight line as a driving route.
- Socket.IO keeps matching, negotiation, delivery status, location, approval,
  and review events current.
- The service worker supports push notifications and the installed mobile web
  experience.

Important frontend locations:

| Code | Responsibility |
|---|---|
| `frontEnd/src/App.tsx` | Route tree and protected route boundaries. |
| `frontEnd/src/state/AuthContext.tsx` | Login, registration, refresh, logout, and account state. |
| `frontEnd/src/lib/api.ts` | REST client, access token, refresh retry, and error mapping. |
| `frontEnd/src/components/AppShell.tsx` | Role-aware authenticated shell and navigation. |
| `frontEnd/src/components/NegotiationWorkspace.tsx` | Shared offers and counteroffers surface. |
| `frontEnd/src/components/RealtimeServices.tsx` | Socket.IO connection and resource subscriptions. |
| `frontEnd/src/pages/RequestsPage.tsx` | Customer request creation, summary, and matching view. |
| `frontEnd/src/pages/TripsPage.tsx` | Driver trip creation and matched requests. |
| `frontEnd/src/pages/DeliveriesPage.tsx` | Delivery state, map, tracking, and reviews. |
| `frontEnd/src/pages/ProfilePage.tsx` | Profile, avatar editor, driver setup, and document review state. |

### Backend container

The API follows this path:

```text
HTTP request
  -> versioned route
  -> security and auth middleware
  -> Zod validation
  -> controller
  -> domain service
  -> Mongoose model / external provider
  -> consistent response envelope
```

The backend is Node.js 20+, Express 5, Mongoose, MongoDB, Socket.IO, Zod,
Helmet, CORS, rate limiters, Web Push, and a transactional email provider.

Important backend locations:

| Code | Responsibility |
|---|---|
| `backend/src/app.js` | Express setup, security middleware, health route, and route mounting. |
| `backend/src/server.js` | Database connection, wilaya seed, Socket.IO startup, and graceful shutdown. |
| `backend/src/routes` | Versioned resource routes. |
| `backend/src/controllers` | Request orchestration and response shaping. |
| `backend/src/services/matchingService.js` | Compatibility checks, ranking, and match visibility. |
| `backend/src/services/pricingService.js` | Price estimates, bounds, and commission calculation. |
| `backend/src/services/routingService.js` | OSRM calls, route caching, distance, and duration. |
| `backend/src/services/authService.js` | Account creation, passwords, access tokens, and sessions. |
| `backend/src/services/emailService.js` | Password-reset and account email delivery. |
| `backend/src/services/pushService.js` | VAPID subscriptions and Web Push notifications. |
| `backend/src/middleware/errorHandler.js` | Safe, consistent API errors. |
| `backend/src/models` | MongoDB schemas and indexes. |

### API surface

The canonical REST prefix is `/api/v1`. Responses follow this envelope:

```json
{
  "success": true,
  "data": {}
}
```

Validation failures use field-level details:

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

The main route groups are:

| Group | Examples of responsibility |
|---|---|
| `/auth` | Register, login, refresh, logout, profile, forgot password, reset password. |
| `/profiles` | Public participant profile and rating summary. |
| `/uploads` | Avatar, vehicle, package, and driver-document files. |
| `/vehicles` and `/driver-applications` | Driver supply setup and review. |
| `/delivery-requests` | Customer shipment lifecycle and matching visibility. |
| `/driver-trips` | Driver service-area supply and matched requests. |
| `/offers` | Initial offers, counters, expiry, acceptance, and history. |
| `/deliveries` | State transitions, location updates, arrival checks, and reviews. |
| `/push` and `/routing` | VAPID subscription and road-following route data. |
| `/admin` | Applications, accounts, deliveries, and audit logs. |

The complete importable contract is [`../openapi.yaml`](../openapi.yaml). The
human API guide is [`../docs/API_ENDPOINTS.md`](../docs/API_ENDPOINTS.md).

## 6. Backend rules worth explaining

These are the rules that make the product more than a set of screens:

1. **The server is authoritative.** The browser can disable a button for a
   better experience, but the API validates permissions, state transitions,
   timing, and location again.
2. **Only approved drivers can provide supply.** Vehicle and document review is
   separate from account registration.
3. **Matching uses service areas.** A driver trip can be published from a
   wilaya to an optional destination wilaya; an exact pickup point is not
   invented when the driver does not have one.
4. **Now and future requests have different visibility windows.** A now
   request has a 30-minute matching window. A future request is public after
   submission so drivers can plan ahead.
5. **Acceptance is a transaction boundary.** One accepted offer creates one
   delivery and closes competing offers. This prevents two drivers from being
   assigned to the same request.
6. **The commission split is private.** Customers see the total; the driver
   and admin see the internal driver/YasGo amounts.
7. **Arrival is geofenced.** The driver cannot mark arrival from an old or
   inaccurate location outside the destination radius.
8. **Sensitive files are scoped.** Driver licence, criminal-record, and vehicle
   documents are not exposed through public profiles.

## 7. Data model in plain language

| Model | What it owns |
|---|---|
| `User` | Account identity, role, status, avatar, ratings, and driver availability. |
| `RefreshSession` | Hashed rotating refresh-token family and revocation state. |
| `Wilaya` | Algerian wilaya name, code, and center coordinates. |
| `Vehicle` | Driver vehicle, capacity, refrigeration, and registration metadata. |
| `DriverApplication` | Licence, criminal-record, uploaded files, status, and admin decision. |
| `DeliveryRequest` | Customer shipment, two stops, timing, requirements, and request status. |
| `DriverTrip` | Driver service areas, departure timing, vehicle, and trip status. |
| `Offer` | Price proposal, creator, participants, expiry, and supersession chain. |
| `Delivery` | The accepted match and execution state. |
| `LocationUpdate` | Driver location, accuracy, timestamp, and delivery reference. |
| `Review` | One participant's rating and comment for a completed delivery. |
| `FileAsset` | Upload metadata and visibility/purpose. |
| `PushSubscription` | Browser endpoint and VAPID keys for notifications. |
| `AuditLog` | Admin and sensitive actions for traceability. |

## 8. Authentication, security, and privacy

- Registration and login use Zod-validated payloads and rate-limited routes.
- Passwords are hashed with `bcryptjs`.
- Access tokens are short-lived and held in browser memory.
- Refresh tokens are opaque, rotated, stored in an HTTP-only cookie, and kept
  as hashes in MongoDB.
- Reuse of an old refresh token revokes its session family.
- Password reset responses are generic so an attacker cannot discover whether
  an email address exists.
- CORS accepts configured client origins, and Helmet supplies baseline HTTP
  security headers.
- Uploads have size/type limits and owner/admin access rules.
- A public profile contains identity and trust information, never private
  driver documents or internal commission data.

When presenting security, describe the boundary in one sentence:

> The browser can request an action, but the API decides whether the actor,
> resource, and state make that action valid.

## 9. Realtime and external services

### Socket.IO

The client authenticates with the current access token. The server puts it in
an account room and allows delivery/request subscriptions only after checking
participation. Events cover matches, offers, delivery state, location,
approvals, and reviews. REST remains the source for full resource state;
Socket.IO tells the UI that something changed.

### Email

The production-friendly free setup uses Brevo's HTTPS API. This avoids the
outbound SMTP restrictions of a free Render service. Password-reset delivery
is logged as a provider failure when the provider is unavailable, while the
user-facing response remains safe and generic.

### Push notifications

The browser registers a Web Push subscription using the public VAPID key. The
private key stays on the API. Drivers can receive a match notification while
the app is not the active tab.

### Routing

OSRM calculates driving geometry, distance, and duration. Leaflet is only the
map renderer. If routing is unavailable, the UI can still show the stops, but
it must not label a straight fallback line as an actual road route.

## 10. Deployment model

```mermaid
flowchart TB
  GitHub[GitHub main branch]
  GitHub --> Vercel[Vercel builds frontEnd]
  GitHub --> Render[Render builds backend]
  Vercel --> Browser[Mobile browser]
  Browser -->|/api/v1 rewrite| Render
  Render --> Atlas[(MongoDB Atlas)]
```

### Vercel

- Build the `frontEnd` project.
- Keep `VITE_API_URL=/api/v1` so browser requests use the same-origin rewrite
  in `vercel.json`.
- Redeploy after a frontend commit or allow the GitHub integration to deploy
  automatically.

### Render

- Build and start the `backend` project.
- Set `NODE_ENV=production`, `MONGODB_URI`, `CLIENT_ORIGIN`, token secrets,
  email provider values, VAPID values, and routing settings in Render's
  environment panel.
- Health check: `/api/v1/health`.
- The API listens on Render's assigned `PORT`.

### Production notes

The free Render service can sleep, and its local filesystem is ephemeral. A
production release should use a non-sleeping instance and durable object
storage for driver documents and avatars. These are operational follow-ups,
not reasons to hide the current behavior in a presentation.

## 11. Testing and release gate

Run the checks from the relevant folder:

```powershell
# Frontend
cd frontEnd
npm ci
npm run lint
npm run build
npm test -- --run
npm run test:e2e

# Backend
cd ..\backend
npm ci
npm test -- --run
```

The browser journeys cover desktop and mobile workflows, including:

- customer request creation, current-location pickup, timing, and summary;
- driver vehicle/application setup and clearer-document review;
- matching recovery and driver-side visibility;
- price slider, offers, counteroffers, tabs, acceptance finality, and privacy;
- profile avatar selection and propagation;
- live tracking and arrival geofence behavior;
- authentication recovery, accessibility, and horizontal-overflow checks.

Before a live demo, run this short smoke test:

1. `GET https://yasgo.onrender.com/api/v1/health` returns `success: true`.
2. The registration screen shows the fixed `+213` prefix.
3. A customer can publish a request and see its confirmation summary.
4. An approved driver can publish a trip and see a compatible request.
5. An offer can be sent, countered, and accepted without leaving the workspace.
6. The accepted offer is final for both participants and creates one delivery.
7. Pickup starts live location sharing.
8. The admin flow can request a clearer document image.

## 12. How to present YasGo

### Recommended seven-slide structure

| Slide | Message | What to show |
|---|---|---|
| 1. The gap | Inter-wilaya delivery is fragmented across calls and messages. | One simple problem statement, not a feature list. |
| 2. The workflow | YasGo makes the exchange visible from request to delivery. | `Request -> Match -> Agree -> Move -> Confirm`. |
| 3. The customer view | The customer gets a clear request form, summary, offers, and tracking. | Mobile request and negotiation screens. |
| 4. The driver view | The driver supplies capacity through a reviewed vehicle and service-area trip. | Driver setup, trip, and match screens. |
| 5. Trust and control | Ratings, public profiles, document review, server validation, and arrival rules reduce ambiguity. | Profile, admin review, and delivery state. |
| 6. The engineering | React/Vite on Vercel, Express/MongoDB on Render, Socket.IO, OSRM, Web Push, and Brevo. | Architecture diagram and one sequence. |
| 7. Evidence and next step | The workflow is tested on desktop and mobile; production hardening is explicit. | Test results, deployment URLs, and follow-ups. |

Keep the slides sparse. A panel should be able to repeat the product sentence
after hearing it once. Put implementation detail in speaker notes or this file,
not in a wall of text on the slide.

### A seven-minute live demo

Use two browser profiles: one customer and one approved driver. Keep an admin
window ready as a short third act.

1. **Open the product (30 seconds).** Start at the deployed landing page and
   say: "YasGo is a mobile-first delivery marketplace for Algerian routes."
2. **Create the request (90 seconds).** Select two wilayas, add a pickup and
   destination landmark, show current location as pickup-only, choose a timing,
   review the summary, and publish.
3. **Show the match (45 seconds).** Switch to the driver profile and show why
   the request is compatible: route area, capacity, refrigeration, and timing.
4. **Negotiate (90 seconds).** Send an offer, move the price slider, counter it
   from the customer, and point out that the earlier price is crossed out.
   Show the participant profile and vehicle from inside the workspace.
5. **Accept and track (90 seconds).** Accept the offer. Show that both sides
   see the accepted state and cannot counter again. Mark pickup and show the
   tracking state and map.
6. **Close the trust loop (45 seconds).** Open the admin review state or show a
   pre-seeded changes-requested application with the requested clearer file.
7. **Explain the implementation (50 seconds).** End with the architecture
   diagram, the API boundary, and the test command that protects the journey.

### Suggested presenter language

Use concrete sentences:

- "The customer does not need to understand the commission calculation; they
  see the price they will pay."
- "The driver publishes a service area, so the system does not ask for a
  pickup precision the driver cannot know."
- "The browser gives immediate feedback, but the API repeats every important
  authorization and state check."
- "Acceptance is the boundary: it closes competing offers and creates one
  delivery."
- "Leaflet draws the map; OSRM supplies the road route."

Avoid saying that the product is "AI-powered," "revolutionary," or "seamless"
unless a specific capability is being demonstrated. YasGo's strongest story is
the workflow and the rules that make it dependable.

## 13. Questions a reviewer may ask

### How does matching work?

The server filters and ranks active trips using pickup and destination wilaya,
optional driver destination, vehicle capacity, refrigeration, timing, driver
approval, and pickup distance. A fresh driver location improves ranking; the
trip-area center is the fallback. Matching is not based on a screenshot or a
client-only filter.

### Why is the driver trip not an exact pickup address?

The driver publishes where they serve, not a promise to stand at one exact
point. The customer request holds the more precise landmark. This keeps supply
creation realistic and leaves exact pickup coordination to the matched delivery.

### Why can the customer not see the commission split?

The customer needs a clear payable total. The driver and admin need the
operational breakdown. The API serializer enforces that visibility instead of
relying only on frontend hiding.

### Is the map a real route?

When OSRM returns geometry, yes: the line follows roads and includes distance
and duration. Leaflet renders that geometry. A direct line is only a fallback
visual and is not presented as driving navigation.

### What happens if a document is unclear?

The admin can request changes for a named document. The application records the
requested file keys and review note, and the driver's setup screen takes them
back to the exact upload step.

### What is not in the current MVP?

Payment processing, guaranteed background GPS while the browser is fully
closed, durable object storage, and automated high-volume background jobs are
follow-ups. Naming these boundaries makes the presentation more credible.

## 14. Evidence map for the presentation

| Claim | Evidence in the repository |
|---|---|
| Mobile-first React product | `frontEnd/src`, `frontEnd/src/styles.css`, Playwright mobile project. |
| Fixed Algerian registration prefix | `frontEnd/src/pages/AuthPage.tsx` and the registration E2E journey. |
| Field-specific errors | `frontEnd/src/lib/api.ts`, `backend/src/middleware/errorHandler.js`, validators. |
| Negotiation in context | `frontEnd/src/components/NegotiationWorkspace.tsx`, `OfferTabs.tsx`, `backend/src/services/pricingService.js`. |
| Compatibility matching | `backend/src/services/matchingService.js`, `driverTripRoutes.js`, `deliveryRequestRoutes.js`. |
| One delivery after acceptance | `backend/src/controllers/offerController.js`, `Delivery` model, marketplace tests. |
| Live location and arrival guard | `DeliveriesPage.tsx`, `LocationUpdate` model, delivery controller, routing service. |
| Driver document review | `ProfilePage.tsx`, `AdminPages.tsx`, `DriverApplication` model and routes. |
| Session persistence | `AuthContext.tsx`, `api.ts`, refresh-session service, auth integration tests. |
| Deployed split | `vercel.json`, `presentation/ARCHITECTURE.md`, Render/Vercel environment settings. |

## 15. Source-of-truth links

- [Project README](../README.md)
- [Product and engineering documentation](../presentation/YASGO_DOCUMENTATION.md)
- [Product requirements document](../presentation/YASGO_PRD.md)
- [Architecture and diagrams](../presentation/ARCHITECTURE.md)
- [REST API endpoint guide](../docs/API_ENDPOINTS.md)
- [Backend explanation](../docs/BACKEND_EXPLANATION.md)
- [OpenAPI contract](../openapi.yaml)
- [Editable diagrams](../io)
- [Active frontend](../frontEnd)
- [Active backend](../backend)

When behavior changes, update the runtime code first, then update the OpenAPI
contract, architecture diagrams, project documentation, and this presentation
guide in the same change.


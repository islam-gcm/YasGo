# YasGo architecture

This is the architecture as implemented in the active `frontEnd` and
`backend` directories. The editable Draw.io files in `io` remain the source
material for diagrams that need to be moved or annotated in a slide deck.

## System context

```mermaid
flowchart LR
  Customer[Customer on mobile browser]
  Driver[Approved driver on mobile browser]
  Admin[YasGo admin]
  Web[Vercel React app]
  API[Render Express API]
  DB[(MongoDB)]
  OSRM[OSRM road routing]
  Mail[Brevo HTTPS email API]
  Push[Web Push / VAPID]

  Customer --> Web
  Driver --> Web
  Admin --> Web
  Web -->|REST + HTTP-only refresh cookie| API
  Web -->|Socket.IO access-token handshake| API
  API --> DB
  API --> OSRM
  API --> Mail
  API --> Push
```

## Runtime containers

```mermaid
flowchart TB
  subgraph Browser[Mobile-first browser application]
    Router[React Router]
    Auth[AuthContext + in-memory access token]
    Shell[Role-aware AppShell]
    Workspace[NegotiationWorkspace]
    Maps[Leaflet + OSRM route geometry]
    Realtime[RealtimeServices + Socket.IO]
  end

  subgraph Server[Express API]
    Routes[Versioned route modules]
    Middleware[Helmet, CORS, validation, auth, rate limits]
    Controllers[Resource controllers]
    Services[Matching, pricing, sessions, email, push, routing]
    Models[Mongoose models]
  end

  Router --> Auth --> Shell
  Shell --> Workspace
  Shell --> Maps
  Shell --> Realtime
  Auth --> Routes
  Realtime --> Routes
  Routes --> Middleware --> Controllers --> Services --> Models
```

## Negotiation and delivery sequence

```mermaid
sequenceDiagram
  participant C as Customer
  participant A as YasGo API
  participant D as Approved driver
  participant W as Negotiation workspace

  C->>A: POST delivery request
  A-->>D: request.match.created (online compatible driver)
  D->>A: POST initial offer
  A-->>C: offer.created
  C->>W: Open offers in context
  C->>A: POST counteroffer (bounded slider)
  A-->>D: offer.countered
  D->>A: PATCH offer accepted
  A->>A: Claim request and create one delivery
  A-->>C: offer.updated + delivery.created
  A-->>D: offer.updated + delivery.created
  D->>A: PATCH delivery picked_up
  D->>A: POST GPS location updates
  A-->>C: delivery.location.updated
  D->>A: PATCH arrived
  A->>A: Validate fresh GPS and destination geofence
  D->>A: PATCH delivered
```

## State boundaries

```mermaid
stateDiagram-v2
  [*] --> pending: request published
  pending --> negotiating: first offer
  negotiating --> pending: offers expire or are declined
  pending --> accepted: offer accepted
  negotiating --> accepted: offer accepted
  pending --> cancelled: customer cancels
  negotiating --> cancelled: customer cancels
  accepted --> [*]: delivery owns the next state

  state delivery {
    [*] --> accepted
    accepted --> picked_up
    picked_up --> in_transit
    in_transit --> arrived: fresh GPS inside radius
    arrived --> delivered
    accepted --> cancelled
  }
```

## Data ownership

| Concern | Owner | Notes |
|---|---|---|
| Account and sessions | `User`, `RefreshSession` | Access tokens stay in memory; refresh tokens are hashed and rotated. |
| Delivery request | `DeliveryRequest` | Stores wilaya, landmark, GeoJSON point, timing, and matching window. |
| Driver supply | `Vehicle`, `DriverApplication`, `DriverTrip` | Drivers publish wilaya service areas; exact pickup is not required. |
| Negotiation | `Offer` | Each counteroffer supersedes the previous actionable offer. |
| Delivery execution | `Delivery`, `LocationUpdate` | One delivery is created on acceptance; tracking is participant-scoped. |
| Trust and operations | `Review`, `AuditLog`, `PushSubscription` | Admin decisions and participant feedback remain traceable. |

## Realtime rooms and events

Socket.IO authenticates with the access token and joins the account room. A
participant may subscribe to a delivery room or a request room only after the
server checks ownership or participation.

Current event families include:

- `request.match.created`, `request.cancelled`
- `offer.created`, `offer.countered`, `offer.updated`, `offer.expired`
- `delivery.created`, `delivery.status.updated`
- `delivery.location.updated`, `delivery.arrival-eligibility.updated`
- `driver.approved`, `review.created`

## Diagram maintenance rule

When a route, state transition, or data ownership rule changes, update the
implementation first, then update `openapi.yaml`, `docs/API_ENDPOINTS.md`,
this document, and the matching Draw.io file in `io` in the same change.

# YasGo product requirements document

**Product:** YasGo
**Status:** Current product baseline and presentation brief
**Date:** 5 August 2026
**Primary market:** Algeria
**Platforms:** Mobile-first web application

## 1. Problem statement

Moving a package between wilayas is often coordinated through calls, informal
messages, and incomplete route information. A customer does not know which
driver is suitable or what a fair price looks like. A driver has no focused way
to discover compatible loads along a route. Once a package is moving, both sides
need dependable status and location updates.

YasGo turns that fragmented exchange into one accountable flow: describe the
shipment, find a compatible approved driver, agree on the price, and track the
delivery.

## 2. Product vision

Make inter-wilaya delivery feel as clear as a modern SaaS workflow: one request,
one negotiation surface, one delivery record, and a visible handoff from
matching to arrival.

## 3. Goals

### Launch goals

- Let a customer publish a complete delivery request in a few mobile steps.
- Let an approved driver publish a route without entering an exact pickup
  address.
- Match by service area, capacity, refrigeration, timing, and pickup distance.
- Keep offers and counteroffers in a shared context with a bounded price slider.
- Make acceptance final and create one delivery atomically.
- Start driver live-location sharing automatically after pickup.
- Give admins a complete driver-document review flow, including clearer-upload
  requests.
- Preserve a field-specific error experience from API to form.

### Success measures

| Metric | Initial signal |
|---|---|
| Request completion | Percentage of started requests published successfully. |
| Time to first offer | Time from publication to the first compatible driver offer. |
| Negotiation completion | Percentage of requests that reach an accepted offer. |
| Match quality | Percentage of driver matches that satisfy capacity and timing constraints. |
| Delivery visibility | Percentage of picked-up deliveries with a fresh location update. |
| Review throughput | Percentage of completed deliveries receiving a review. |
| Support load | Validation and state-transition errors per completed delivery. |

## 4. Personas

### Customer

Needs a clear price, a trustworthy driver, and confidence that the package can
be found after pickup. Uses a phone, may know a landmark better than a street
address, and wants a simple confirmation before publishing.

### Driver

Already plans a route and wants to fill available capacity without exposing an
exact home or pickup address. Needs a fast approval flow, an honest price range,
and a clear list of compatible requests.

### Admin

Needs to make evidence-based approval decisions, ask for a clearer document
without restarting an application, and understand what happened when a delivery
or account needs intervention.

## 5. User stories

### Account and session

1. As a customer, I want to register with an Algerian mobile number so that my
   account has a locally meaningful contact identity.
2. As a driver, I want to register as a driver so that I can start the approval
   flow without creating a second account.
3. As a user, I want to reopen the app without logging in again while my refresh
   session is valid.
4. As a user, I want a reset link sent to my email without exposing whether an
   account exists.
5. As a user, I want changing my password to close other refresh sessions.
6. As a user, I want to update my name, phone, and profile photo once and see
   the new identity everywhere in the app.

### Customer request

7. As a customer, I want to choose pickup and destination wilayas so that the
   route is unambiguous.
8. As a customer, I want to enter a landmark or street for both stops so that a
   driver sees `wilaya, landmark` rather than only `wilaya, wilaya`.
9. As a customer, I want current location to fill pickup only so that the
   destination is never overwritten by a device-location shortcut.
10. As a customer, I want the current pickup wilaya to be selected automatically
    when location permission is available.
11. As a customer, I want to publish now or schedule a future pickup without a
    past-time validation race.
12. As a customer, I want a summary before publication so that I can correct a
    wrong stop, weight, or timing choice.
13. As a customer, I want an immediate request to remain visible for 30 minutes
    and then explain that no nearby driver was found.
14. As a customer, I want a scheduled request to be public immediately while
    still matching against its preferred time.
15. As a customer, I want package dimensions, weight, category, description, and
    refrigeration to be part of matching.

### Driver supply and approval

16. As a driver, I want to add a vehicle with clear upload feedback so that a
    registration failure tells me which document needs attention.
17. As a driver, I want the setup shortcut to open the application directly.
18. As a driver, I want to review licence, criminal-record, and vehicle details
    before submitting them.
19. As a driver, I want to know exactly which document an admin needs replaced.
20. As a driver, I want approval status and review notes visible in my profile.
21. As an approved driver, I want to go online only after location permission is
    ready.
22. As a driver, I want to publish a trip using wilaya service areas so that I
    can protect my exact pickup address.
23. As a driver, I want to choose an optional destination wilaya so that open
    destination trips remain useful.
24. As a driver, I want matches ranked by pickup distance and timing so that the
    most practical load appears first.

### Offers and negotiation

25. As a driver, I want a server-calculated price range so that I do not send an
    offer outside the permitted bounds.
26. As a driver, I want to see my amount, driver share, and YasGo share so that
    the commercial split is clear to me.
27. As a customer, I want to see the total offer without seeing internal
    commission allocation.
28. As either participant, I want to counter from the same offer workspace so
    that I do not lose the request context.
29. As either participant, I want the price slider to stay within server bounds.
30. As a participant, I want an accepted offer to show as accepted for both sides
    and to disable further counteroffers.
31. As a participant, I want expired, declined, and superseded offers to explain
    why they are no longer actionable.
32. As a customer, I want competing offers to close when one offer is accepted
    so that two deliveries cannot be created for one request.

### Delivery and trust

33. As a driver, I want pickup to start live location sharing automatically.
34. As a customer, I want to see a road-following route and a fresh location
    timestamp instead of a misleading straight line.
35. As a driver, I want arrival to be guarded by a destination radius and fresh
    GPS accuracy.
36. As either participant, I want a delivery status timeline from acceptance to
    completion.
37. As a participant, I want to review the other participant after delivery.
38. As a customer, I want the first accepted driver to receive a welcome
    notification.
39. As a user, I want push subscriptions to survive normal app reopening.

### Admin operations

40. As an admin, I want to filter driver applications by status and search.
41. As an admin, I want to inspect private driver documents only when reviewing
    an application.
42. As an admin, I want to request a clearer licence, criminal record, or vehicle
    registration image with a written reason.
43. As an admin, I want account status changes to require a reason.
44. As an admin, I want delivery filters for driver, customer, wilaya, status,
    and date range.
45. As an admin, I want an audit trail for approval, account, and delivery
    actions.

## 6. Functional requirements

### FR-1 — Identity and sessions

The API must validate names, email, password length, and Algerian mobile format.
Access tokens are short-lived and held in memory; refresh tokens are HTTP-only,
rotated, hashed, and revocable.

### FR-2 — Request timing and publication

`publicationMode=now` sets a 30-minute matching window. Future requests are
published when submitted but are filtered by the matching date window. All
preferred dates must be current-minute or future.

### FR-3 — Matching

Matching must consider request status, matching expiry, pickup wilaya, optional
destination wilaya, vehicle capacity, refrigeration, and a departure-time
window. Results are sorted by pickup distance, using fresh driver location when
available and the trip-area center otherwise.

### FR-4 — Negotiation

Every offer stores its total amount and internal split. Counteroffers supersede
the previous actionable offer. The API must reject actions against accepted,
expired, declined, or superseded offers and must enforce turn order.

### FR-5 — Delivery lifecycle

Acceptance claims the request and creates one delivery. Status transitions are
strict. Arrival requires fresh, sufficiently accurate GPS inside the configured
destination radius. Picked-up deliveries emit tracking updates to authorized
participants.

### FR-6 — Driver review

The application status model must support `pending`, `approved`,
`changes_requested`, and `rejected`. `changes_requested` must include at least
one requested document and a decision note.

## 7. Non-functional requirements

- Mobile-first layout at common phone widths with no horizontal overflow.
- Keyboard-accessible dialogs and form controls with field-level error links.
- Clear loading, empty, error, and success states for every network surface.
- Strict input validation at the API boundary.
- Private document and commission visibility enforced on the server.
- A production build that can be deployed independently to Vercel and Render.
- Test coverage for customer, driver, admin, negotiation, matching recovery,
  profile identity, live location, and accessibility paths.

## 8. Acceptance criteria

### Request publication

- A customer can publish a complete request from a phone-sized viewport.
- Current location affects pickup only and resolves a wilaya.
- The confirmation summary includes both landmarks, package information, and
  timing.
- A past time is rejected at the field and API layers.

### Matching and offers

- A compatible request appears for an online approved driver.
- Price bounds come from the API and the slider cannot submit outside them.
- Customer responses do not contain `driverTakeDA` or `yasgoTakeDA`.
- Acceptance is final and creates one delivery.

### Delivery

- Pickup starts automatic driver location sharing.
- The map uses road route geometry when available.
- Arrival is blocked outside the geofence or when the location is stale.

### Administration

- An admin can request one clearer document with a reason.
- The driver sees the requested document and application status.
- Account and review changes remain visible in the audit trail.

## 9. Scope boundaries

The current product does not include online payments, driver payouts, a native
iOS/Android binary, multi-stop routing, a public marketplace search engine, or
automated OCR of uploaded documents. Those are intentionally separate roadmap
items, not hidden assumptions in the launch flow.

## 10. Roadmap

### Near term

- Durable object storage for uploads.
- Non-sleeping API hosting and structured observability.
- A YasGo-owned sender domain and email templates.
- Background expiry and notification jobs.

### Next stage

- Payment authorization and settlement.
- Driver payout ledger and dispute workflow.
- Saved addresses and repeat shipments.
- More precise ETA and route deviation alerts.

### Later

- Native app shell or installable PWA enhancements.
- Multi-stop routes and capacity bundling.
- Partner APIs for businesses and logistics operators.

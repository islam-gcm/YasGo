# YasGo presentation pack

This folder is the short path into the project for a reviewer, supervisor, or
new engineer. It is written from the current codebase rather than from the
early prototype.

| File | Use it for |
|---|---|
| [`YASGO_DOCUMENTATION.md`](YASGO_DOCUMENTATION.md) | Complete product and engineering brief. |
| [`YASGO_PRD.md`](YASGO_PRD.md) | Product requirements, scope, acceptance criteria, and roadmap. |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Current system diagrams and technical narrative. |
| [`YASGO_OPENAPI.yaml`](YASGO_OPENAPI.yaml) | Presentation-local Swagger/OpenAPI contract. |

## Suggested presentation flow

1. Start with the customer journey: request, match, negotiate, track.
2. Show the driver journey: approval, service-area trip, matching, offer.
3. Open the negotiation workspace and explain why neither participant needs to
   leave the context of the request.
4. Show the accepted-offer boundary: the offer becomes final for both sides,
   the delivery is created once, and commission details stay driver/admin-only.
5. Finish with live location, arrival geofencing, admin document review, and
   the production deployment.

The example names and phone numbers in the documentation are synthetic fixtures
for a presentation. They are not credentials and must not be used for login.

`YASGO_OPENAPI.yaml` is the presentation copy of the root [`openapi.yaml`](../openapi.yaml).
Keep both files synchronized when API routes or schemas change.

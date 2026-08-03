# YasGo Frontend

Mobile-first React client for the YasGo Express and MongoDB API.

## Run locally

1. Start the backend from `../backend` with `npm run dev`.
2. In this folder, run `npm install` and then `npm run dev`.
3. Open `http://localhost:5173`.

Vite proxies `/api` and `/socket.io` to `http://localhost:5000` in development. For a separate deployed API, copy `.env.example` to `.env` and set `VITE_API_URL` and `VITE_SOCKET_URL`.

## Included product areas

- Secure registration, login, refresh-cookie sessions, account recovery, and profiles.
- Sender delivery requests, offer negotiation, delivery tracking, and reviews.
- Driver vehicle/application onboarding, availability, trips, matching, pricing, offers, and live location updates.
- Admin driver approvals, account controls, and delivery oversight.
- Responsive layouts, reduced-motion support, installable PWA shell, and real-time Socket.IO refresh.

The access token is held in memory only. The service worker explicitly excludes API and Socket.IO traffic from caching.

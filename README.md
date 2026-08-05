# YasGo

YasGo is a mobile-first delivery marketplace for Algeria. A customer publishes
a shipment, approved drivers discover compatible loads, both sides agree on a
price in one negotiation workspace, and the delivery is tracked from pickup to
arrival.

The product is a web application designed for phone-sized screens. The current
production deployment is split between Vercel and Render:

- Web app: <https://yas-go.vercel.app>
- API: <https://yasgo.onrender.com>
- API health: <https://yasgo.onrender.com/api/v1/health>

## Repository map

| Directory | Purpose |
|---|---|
| `frontEnd` | Active React + TypeScript + Vite application. |
| `backend` | Active Express + MongoDB API and Socket.IO server. |
| `docs` | API reference and backend implementation notes. |
| `openapi.yaml` | Importable OpenAPI 3.0 contract. |
| `io` | Editable Draw.io system, database, and class diagrams. |
| `design` | Logo source files and exported brand assets. |
| `Yas-design` | Original visual references retained for design traceability. |
| `presentation` | Presentation-ready documentation, architecture, and PRD. |
| `testing` | Presentation guide and testing notes for the active project. |

## Run locally

### API

```powershell
cd backend
npm ci
# create backend/.env from the environment contract in the project documentation
npm run seed
npm start
```

The API listens on `http://localhost:5000` by default. It needs a reachable
MongoDB connection and the required secrets from the deployment guide.

### Web app

```powershell
cd frontEnd
npm ci
npm run dev
```

The Vite development server runs on `http://localhost:5173` and proxies API
and Socket.IO traffic to the local backend.

## Quality commands

```powershell
cd frontEnd
npm run lint
npm run build
npm test -- --run
npm run test:e2e

cd ..\backend
npm test -- --run
```

## Documentation

- [Project documentation](presentation/YASGO_DOCUMENTATION.md)
- [Product requirements document](presentation/YASGO_PRD.md)
- [Current architecture and diagrams](presentation/ARCHITECTURE.md)
- [REST API reference](docs/API_ENDPOINTS.md)
- [OpenAPI contract](openapi.yaml)
- [Presentation OpenAPI copy](presentation/YASGO_OPENAPI.yaml)
- [Backend implementation notes](docs/BACKEND_EXPLANATION.md)

## Design direction

The interface uses the YasGo truck mark, a restrained glass-panel system, a
compact mobile layout, clear status language, and motion only where it helps a
user understand state. The design source files remain in `design` and
`Yas-design`; the deployed assets live in `frontEnd/public`.

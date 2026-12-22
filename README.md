# VoyaGo Chat Service

[![CI](https://github.com/rezinsaleem/VoyaGo-Chat-Service/actions/workflows/ci.yml/badge.svg)](https://github.com/rezinsaleem/VoyaGo-Chat-Service/actions/workflows/ci.yml)

One-to-one messaging between passengers and drivers: persisted messages, paginated history (cursor-based), an inbox of conversations with unread counts, and read receipts. Real-time delivery is handled by the gateway's Socket.IO server, which calls this service.

It is a gRPC service (contract in [`proto/`](proto/)) that the
[API Gateway](https://github.com/rezinsaleem/VoyaGo-ApiGateway) calls. Architecture, the
full stack and the roadmap are documented in
[VoyaGo-Infra](https://github.com/rezinsaleem/VoyaGo-Infra).

## Run locally

Needs: MongoDB.

```bash
cp .env.example .env   # see comments in the file
npm install
npm run dev            # gRPC on 0.0.0.0:50004
```

| Script                                  | What it does                                |
| --------------------------------------- | ------------------------------------------- |
| `npm run dev`                           | Watch mode with tsx                         |
| `npm run build` / `npm start`           | Compile to `dist/` / run the compiled build |
| `npm run typecheck` · `lint` · `format` | Type check, ESLint, Prettier                |
| `npm test`                              | Vitest suite (see below)                    |

The service validates its environment at startup and exits with a list of anything that is
missing or invalid.

## Tests

```bash
MONGO_TEST_URL=mongodb://localhost:27017 npm test
```

Integration tests use a real MongoDB (their own database). Covers message validation, cursor pagination (including messages sharing a timestamp), conversation isolation, inbox ordering and unread counts.

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs type check, lint, format check,
tests against MongoDB service containers, build and a Docker image build on every push and pull request.

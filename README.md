# VoyaGo Chat Service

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

The service validates its environment at startup and exits with a list of anything that is
missing or invalid.

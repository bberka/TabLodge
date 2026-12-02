# Sync server (`apps/server`)

Hono sync server: Docker (Node, SQLite) or Cloudflare Worker + Durable Object. Docs: [Self hosting](../self-hosting.md); protocol: [Architecture](../architecture.md#sync-protocol), [ADR 1](../adr/0001-record-level-sync-protocol.md).

## Layout

| Path | Holds |
| --- | --- |
| `src/` | `api.ts`, SQLite change log, `node.ts`, `worker.ts` |
| `scripts/` | `cloudflare-deploy.ts`, `deploy-cloudflare.ts`, `setup-cloudflare.ts`, `transfer.ts` |
| `cloudflare-deploy/` | Button copy, update workflow, `worker.js`, `deploy.js` |
| `Dockerfile`, `compose*.yaml`, `wrangler.jsonc`, `fly.toml`, `railway.toml` | Docker, Cloudflare, Fly.io, Railway configs (root `render.yaml` for Render) |

Imports shared protocol from `apps/extension/src/shared/sync/`.

## Rules

- After editing `src/` or shared sync code, run `pnpm run cf:bundle` and commit `cloudflare-deploy/worker.js` (test checks).
- Keep `cloudflare-deploy/wrangler.jsonc` and `wrangler.jsonc` aligned (name, compatibility date, DO binding, migrations, vars; test checks).
- Never remove `migrations` or add `deleted_classes` for `SyncLibrary` (deletes library).
- Bump `PROTOCOL_VERSION` (`apps/extension/src/shared/sync/change-log.ts`) only on breaking change; add first release to `PROTOCOL_RELEASES` (`apps/extension/src/shared/sync/compat.ts`).
- New `features` entry needs row in `SERVER_FEATURES` (`compat.ts`) and [Self hosting](../self-hosting.md#update).
- Docker build copies `apps/server`, `apps/extension/src/shared`, root workspace files, `patches/` (pnpm checks all listed patches); update `Dockerfile` for new import paths.
- Keep `render.yaml`, `fly.toml`, `railway.toml` aligned with `Dockerfile` (`/health`, `/data`, `8787`, `ghcr.io/bberka/tablodge-sync:latest`, no hardcoded `TABLODGE_SYNC_TOKEN`; `tests/paas-deploy.test.ts` checks).
- Image/release workflows: [CI](ci.md#sync-server-image).

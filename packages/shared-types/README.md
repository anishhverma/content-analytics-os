# @content-os/shared-types

Reserved for future cross-app type sharing.

**Current state (Phase 1):** Empty. The web app generates its own TypeScript types directly from the FastAPI OpenAPI schema via `npm run types:generate` (output: `apps/web/src/types/api.d.ts`).

**Why does this package exist if it's empty?**

If we later add a mobile app, a CLI, or any other TypeScript consumer of the API, we'll want a single source of generated types rather than each consumer regenerating its own. This package is the natural home for that. Keeping the folder in place from day one means we don't have to restructure the monorepo when the second consumer arrives.

For now, leave it empty. Don't add this as a dependency to the web app yet.

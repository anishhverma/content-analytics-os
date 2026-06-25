# syntax=docker/dockerfile:1.7

# ──────────────────────────────────────────────────────────────────────────────
# Multi-stage Dockerfile for the Next.js web app.
#
# Targets:
#   - `dev`    → bind-mounted source, `next dev` with hot reload
#   - `builder`→ produces the standalone Next.js build artifacts
#   - `prod`   → minimal runtime image (~150 MB), runs the standalone server
#
# docker-compose.yml picks the `dev` target for local dev. The Railway/Vercel
# pipeline will build the `prod` target (or use Vercel native).
# ──────────────────────────────────────────────────────────────────────────────

ARG NODE_VERSION=20.18-alpine

# ── base ──────────────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION} AS base
WORKDIR /app
# libc6-compat is required for some Next.js native deps (sharp, swc) on Alpine.
RUN apk add --no-cache libc6-compat
ENV NEXT_TELEMETRY_DISABLED=1

# ── dev ───────────────────────────────────────────────────────────────────────
# Used by docker-compose. Source is bind-mounted, so we only need deps here.
FROM base AS dev
COPY package.json ./
# We deliberately don't copy a lockfile here — the dev image regenerates it
# inside the container on first run, and the host mount persists it.
RUN npm install --no-audit --no-fund
ENV NODE_ENV=development
EXPOSE 3000
CMD ["npm", "run", "dev"]

# ── deps ──────────────────────────────────────────────────────────────────────
# Installs prod+dev deps for the build stage. Cached separately from source
# so deps only re-install when package.json changes.
FROM base AS deps
COPY package.json package-lock.json* ./
RUN npm ci --no-audit --no-fund || npm install --no-audit --no-fund

# ── builder ───────────────────────────────────────────────────────────────────
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NODE_ENV=production
RUN npm run build

# ── prod ──────────────────────────────────────────────────────────────────────
FROM base AS prod
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Run as a non-root user.
RUN addgroup --system --gid 1001 nodejs \
 && adduser --system --uid 1001 nextjs

# Copy the standalone server + static assets only.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]

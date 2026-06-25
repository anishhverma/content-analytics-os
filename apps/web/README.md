# @content-os/web

Next.js 14 dashboard for Content Analytics OS.

## Stack

- **Next.js 14** App Router (React Server Components)
- **TypeScript** strict mode
- **Tailwind CSS** with shadcn/ui design tokens (CSS variable theming)
- **TanStack Query** for server state + caching
- **Zustand** for local UI state
- **Recharts** for analytics visualizations
- **Supabase SSR** for auth (cookie-based session)
- **Zod** for env + form validation

## Layout

```
src/
├── app/                # App Router routes
│   ├── layout.tsx      # Root layout, providers
│   ├── page.tsx        # Landing / system status
│   └── globals.css     # Tailwind + design tokens
├── components/         # Shared UI components
│   └── ui/             # shadcn/ui primitives (added per-phase)
├── features/           # Feature-scoped components, hooks, types
├── hooks/              # Cross-feature hooks
├── lib/                # Clients, utilities, providers
│   ├── api.ts          # Typed fetch wrapper for FastAPI
│   ├── env.ts          # Zod-validated env
│   ├── utils.ts        # cn() helper
│   ├── query-provider.tsx
│   ├── theme-provider.tsx
│   └── supabase/       # @supabase/ssr clients
├── types/              # Generated API types + manual types
├── middleware.ts       # Supabase session refresh
└── styles/             # Future: theme overrides per brand
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start dev server on :3000 with hot reload |
| `npm run build` | Production build (standalone output) |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run type-check` | `tsc --noEmit` |
| `npm run format` | Prettier (writes) |
| `npm run types:generate` | Pull OpenAPI schema from running API → typed client |

## Env

Copy `.env.example` to `.env.local`. Only `NEXT_PUBLIC_API_URL` is needed to boot in Phase 1; Supabase keys come online in Phase 3.

## How the app fits the wider system

The web app is a thin shell around the FastAPI backend. All business logic, platform integrations, AI calls, and background work live in `apps/api` and `apps/worker`. The web app's job is rendering, interaction, and routing — nothing more. See `/docs/ARCHITECTURE.md` at the repo root for the full picture.

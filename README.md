# Web Vitals Backend

Express API for WebVitals Doctor. It runs a Lighthouse performance audit for a URL and returns a plain-English summary plus score history.

## How audits run

| Mode | When | Notes |
|---|---|---|
| `psi` (recommended) | `PSI_API_KEY` is set | Lighthouse runs on Google's servers via the PageSpeed Insights API. Tiny memory footprint, works on free hosting. |
| `local` | no key, or `LIGHTHOUSE_MODE=local` | Launches Chrome on this machine. Needs ~1 GB RAM; runs are queued one at a time. |

Both modes produce the same Lighthouse result, so the response shape is identical.

## Quick start

Requires **Node 22.19+** (see `.nvmrc`).

```bash
npm install
cp .env.example .env   # add PSI_API_KEY (optional for local mode)
npm run dev            # http://localhost:5000
```

Optional history: create a Supabase project, run `supabase/schema.sql` in its SQL editor, and set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Without them, everything works except history.

## API

- `GET /health` returns `{ status, mode }`.
- `GET /api/lighthouse/:encodedUrl[?fresh=1]` audits the URL.
  - Results are cached for 10 minutes per URL (`fresh=1` skips the cache).
  - Rate limited to 10 new audits per IP per 10 minutes (`429` + `Retry-After`).
  - Private/local addresses are rejected (`400`).

## Scripts

- `npm run dev`: watch mode with tsx
- `npm run build`: compile to `dist/`
- `npm start`: run the compiled server

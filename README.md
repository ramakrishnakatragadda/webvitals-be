# Web Vitals Backend

Express API for [WebVitals Doctor](https://webvitals-doctor.netlify.app). Give it a URL and it returns the page's Lighthouse performance results as a plain-English summary: score, Core Web Vitals, insights, top opportunities and score history.

## How it works

Audits run on **Google's servers through the [PageSpeed Insights API](https://developers.google.com/speed/docs/insights/v5/get-started)** (PSI). The API runs Lighthouse and returns the full report, which this server turns into a summary. This server never launches a browser, so it needs very little memory and runs fine on free hosting.

```
UI (Netlify) ──► this API (Render) ──► PageSpeed Insights API (Google runs Lighthouse)
                       │
                       └──► Supabase (score history, optional)
```

The PSI API is free with an API key (default quota about 25,000 requests/day). Results are cached for 10 minutes per URL, and each visitor is rate limited, so normal use stays far below the quota.

### Local Chrome fallback (development only)

If no `PSI_API_KEY` is set, or `LIGHTHOUSE_MODE=local`, the server launches Chrome itself and runs Lighthouse locally. That's useful offline or without a key, but it needs about 1 GB of RAM, so runs are queued one at a time. It isn't used in production.

## Quick start

Requires **Node 22.19+** (see `.nvmrc`).

```bash
npm install
cp .env.example .env   # then add your PSI_API_KEY
npm run dev            # http://localhost:5000
```

### Getting a PSI API key

1. In the [Google Cloud Console](https://console.cloud.google.com/), create or pick a project.
2. Enable the **PageSpeed Insights API**.
3. Under **APIs & Services → Credentials**, create an API key and restrict it to the PageSpeed Insights API.
4. Put it in `.env` as `PSI_API_KEY=...`. `.env` is git-ignored, so never commit the key.

No billing account is needed. Without a key, Google rejects most requests with a "quota exceeded" error.

### Score history (optional)

Create a Supabase project, run `supabase/schema.sql` in its SQL editor, and set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Without them everything works except history.

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `PSI_API_KEY` | Yes (production) | Google PageSpeed Insights API key. |
| `FRONTEND_URL` | Recommended | Allowed CORS origin(s), comma-separated, e.g. `https://webvitals-doctor.netlify.app`. Empty allows all. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | No | Enables score history. |
| `LIGHTHOUSE_MODE` | No | `psi` or `local`. Defaults to `psi` when a key is set. |
| `CHROME_PATH` | No | Chrome location for local mode, if not auto-detected. |
| `PORT` | No | Defaults to `5000`. |

Tuning: `ANALYSIS_TIMEOUT_MS` (120000), `CACHE_TTL_MS` (600000), `RATE_LIMIT_MAX` (10), `RATE_LIMIT_WINDOW_MS` (600000).

## API

- `GET /health` returns `{ status, mode }`. `mode` should be `psi` in production.
- `GET /api/lighthouse/:encodedUrl[?fresh=1]` audits the URL.
  - Results are cached for 10 minutes per URL (`fresh=1` skips the cache).
  - Rate limited to 10 new audits per IP per 10 minutes (`429` + `Retry-After`).
  - Private/local addresses are rejected (`400`).

## Deployment (Render)

The service deploys automatically from `main`. Set `PSI_API_KEY`, `FRONTEND_URL` and the Supabase variables in the Render dashboard (never in the repo).

The live service currently uses build command `npm install` and start command `npm run dev`. To make that work in production, it also sets `NPM_CONFIG_INCLUDE=dev`, so `npm install` keeps `tsx`. For faster cold starts, switch it to the compiled build:

- Build command: `npm ci --include=dev && npm run build`
- Start command: `npm start`
- Health check path: `/health`

`render.yaml` describes that setup for new services.

## Scripts

- `npm run dev`: watch mode with tsx
- `npm run build`: compile to `dist/`
- `npm start`: run the compiled server

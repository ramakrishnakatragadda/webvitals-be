# Web Vitals Backend

Node.js/Express backend for the Web Vitals Doctor application.

## Quick Start

1. Run the initialization script:
   ```bash
   node init.js
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create a `.env` file from `.env.example`:
   ```bash
   cp .env.example .env
   ```

4. Start the development server:
   ```bash
   npm run dev
   ```

The server will run on `http://localhost:5000` by default.

## Available Scripts

- `npm run dev` - Run development server with hot reload
- `npm run build` - Build TypeScript to JavaScript
- `npm start` - Start the production server

## Project Structure

```
src/
  ├── index.ts      # Main entry point
  └── ...           # Add your routes, controllers, etc.
```

## Environment Variables

See `.env.example` for available configuration options.

Required environment variables:
- `PORT` - Server port (default: 5000)
- `DATABASE_URL` - Supabase PostgreSQL connection string

### Supabase Setup

1. Get your connection string from Supabase dashboard:
   - Go to Settings > Database
   - Copy the "Connection string" (Transaction mode recommended)
   - Format: `postgresql://postgres:[PASSWORD]@[HOST]:5432/postgres`

2. Add to `.env` file:
   ```
   DATABASE_URL=postgresql://postgres:your-password@db.your-project.supabase.co:5432/postgres
   ```

3. The database table will be created automatically on first run.

## API Endpoints

- `POST /api/lighthouse` - Run Lighthouse audit for a URL
  - Body: `{ "url": "https://example.com" }`
  - Saves results to database with timestamp
  
- `GET /api/lighthouse/history/:url` - Get historical runs for a URL
  - Returns all previous audits for the specified URL

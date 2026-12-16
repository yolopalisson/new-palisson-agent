import { loadEnvConfig } from '@next/env';
import { defineConfig } from 'drizzle-kit';

// Drizzle Kit only auto-loads .env, not .env.local. Load it the way Next.js does.
loadEnvConfig(process.cwd());

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;

if (!url) {
  throw new Error(
    'DATABASE_URL / DATABASE_URL_UNPOOLED missing. Add the Neon branch connection string to .env.local at the repo root.'
  );
}

export default defineConfig({
  schema: './lib/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: { url },
});
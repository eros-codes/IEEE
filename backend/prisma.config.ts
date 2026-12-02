import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// DATABASE_URL is only needed for migrate/seed; `prisma generate` (run on npm install) works without it.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'ts-node prisma/seed.ts' },
  ...(process.env.DATABASE_URL ? { datasource: { url: process.env.DATABASE_URL } } : {}),
});

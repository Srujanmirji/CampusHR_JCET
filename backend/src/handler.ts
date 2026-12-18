import { waitUntil } from '@vercel/functions';
import { createApp } from './app.js';
import { envSchema } from './config/env.js';
import { createPrismaClient } from './database/prisma.js';
import { createPrismaAuthRepository } from './modules/auth/auth.repository.js';

// The Express app wired to its environment. Vercel serves this as the /api
// function; server.ts listens on it for local development.
// ponytail: push delivery needs a worker and Hobby cron runs once a day, so
// it stays off even if the variable was copied over. Move the push worker into
// a /api/cron route when on Pro.
const parsed = envSchema.safeParse({ ...process.env, PUSH_ENABLED: 'false' });
if (!parsed.success) {
  throw new Error(
    `Invalid environment variables: ${parsed.error.issues
      .map((issue) => issue.path.join('.'))
      .join(', ')}`,
  );
}

const prisma = createPrismaClient(parsed.data.DATABASE_URL);

export default createApp(parsed.data, {
  authRepository: createPrismaAuthRepository(prisma),
  prisma,
  defer: waitUntil,
});

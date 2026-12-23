import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

export function createPrismaClient(
  databaseUrl: string,
  max = process.env.NODE_ENV === 'test' ? 1 : 2,
) {
  return new PrismaClient({
    // Every serverless instance holds its own pool against Railway's Postgres
    // (default 100 connections), so keep each instance small (2 in prod) and
    // serialize (1) against single-session in-memory PGlite in tests.
    adapter: new PrismaPg({
      connectionString: databaseUrl,
      max,
      idleTimeoutMillis: 10_000,
    }),
  });
}

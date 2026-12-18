import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

export function createPrismaClient(databaseUrl: string) {
  return new PrismaClient({
    // Every serverless instance holds its own pool against Railway's Postgres
    // (default 100 connections), so keep each one small and let idle ones go.
    adapter: new PrismaPg({
      connectionString: databaseUrl,
      max: 5,
      idleTimeoutMillis: 10_000,
    }),
  });
}

/* eslint-disable @typescript-eslint/no-explicit-any, sonarjs/redundant-type-aliases */
import 'server-only';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  DatabaseConfigurationError,
  assertProductionDatabaseConfig,
} from '@/lib/security/database-guard';

type PrismaClientType = any;

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClientType | undefined
};

export function getPrismaClient(): PrismaClientType | null {
  if (typeof window !== 'undefined') {
    return null;
  }
  if (globalForPrisma.prisma) {
    return globalForPrisma.prisma;
  }
  const connectionString =
    process.env.NODE_ENV === 'production'
      ? assertProductionDatabaseConfig(process.env)
      : process.env.DATABASE_URL;
  if (!connectionString) {
    return null;
  }
  try {
    const adapter = new PrismaPg({ connectionString });
    globalForPrisma.prisma = new PrismaClient({ adapter });
    return globalForPrisma.prisma;
  } catch (err) {
    if (err instanceof DatabaseConfigurationError) {
      throw err;
    }
    console.error('[Prisma] Failed to initialize PrismaClient:', err);
    return null;
  }
}

export const prisma = new Proxy({} as PrismaClientType, {
  get(_target, prop) {
    const client = getPrismaClient();
    if (!client) {
      return undefined;
    }
    const val = (client as unknown as Record<string, unknown>)[prop as string];
    if (typeof val === 'function') {
      return val.bind(client);
    }
    return val;
  }
});

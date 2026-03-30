import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  pool?: Pool;
};

export function getPrisma(): PrismaClient | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;

  if (globalForPrisma.prisma) return globalForPrisma.prisma;

  const pool =
    globalForPrisma.pool ??
    new Pool({
      connectionString: url,
      max: 10,
    });
  globalForPrisma.pool = pool;

  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = prisma;
  } else {
    globalForPrisma.prisma = prisma;
  }

  return prisma;
}

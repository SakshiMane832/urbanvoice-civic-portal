import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  uv_prisma: PrismaClient | undefined
}

export const db =
  globalForPrisma.uv_prisma ??
  new PrismaClient({
    log: ['query'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.uv_prisma = db

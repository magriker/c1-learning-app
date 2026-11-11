import { createPrismaClient } from './create-prisma'
import { getDatabaseUrl } from './database-url'

const globalDatabase = globalThis as typeof globalThis & {
  learningPrisma?: ReturnType<typeof createPrismaClient>
}

export function getPrisma() {
  globalDatabase.learningPrisma ??= createPrismaClient(getDatabaseUrl())
  return globalDatabase.learningPrisma
}

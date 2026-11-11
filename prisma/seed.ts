import 'dotenv/config'
import { createPrismaClient } from '../server/utils/create-prisma'
import { getDatabaseUrl } from '../server/utils/database-url'
import { seedSample } from './seed-data'

const prisma = createPrismaClient(getDatabaseUrl())
try {
  const passage = await seedSample(prisma)
  console.log(`Sample passage ready: ${passage.id}`)
} finally {
  await prisma.$disconnect()
}

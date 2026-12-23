import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { seedSample } from '../prisma/seed-data'
import { seedPartOneSample } from '../prisma/seed-part-one'
import { seedPartTwoSample } from '../prisma/seed-part-two'
import { seedPartThreeSample } from '../prisma/seed-part-three'
import { seedPartFourSample } from '../prisma/seed-part-four'
import { seedPartSixSample } from '../prisma/seed-part-six'
import { seedPartSevenSample } from '../prisma/seed-part-seven'
import { createTestDatabase } from './helpers/database'

const database = await createTestDatabase()
await seedSample(database.prisma)
await seedPartOneSample(database.prisma)
await seedPartTwoSample(database.prisma)
await seedPartThreeSample(database.prisma)
await seedPartFourSample(database.prisma)
await seedPartSixSample(database.prisma)
await seedPartSevenSample(database.prisma)
await database.prisma.$disconnect()

const server = spawn(process.execPath, [
  resolve('node_modules/nuxt/bin/nuxt.mjs'), 'dev', '--host', '127.0.0.1', '--port', '3210', '--no-fork',
], {
  env: {
    ...process.env, DATABASE_URL: database.url, OPENAI_API_KEY: '',
    NUXT_IGNORE_LOCK: '1', NUXT_BUILD_DIR: '.nuxt-e2e',
  },
  stdio: 'inherit',
  windowsHide: true,
})

process.on('SIGINT', () => server.kill())
process.on('SIGTERM', () => server.kill())
server.on('exit', async (code) => {
  await database.cleanup()
  process.exit(code ?? 0)
})

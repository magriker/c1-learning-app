import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { createPrismaClient } from '../../server/utils/create-prisma'
import { applyMigrations } from '../../scripts/apply-migrations'

export async function createTestDatabase() {
  const directory = await mkdtemp(join(tmpdir(), 'c1-learning-test-'))
  const url = `file:${join(directory, 'test.db').replaceAll('\\', '/')}`
  await applyMigrations(url)
  const prisma = createPrismaClient(url)
  return {
    prisma,
    url,
    async cleanup() {
      await prisma.$disconnect()
      // Only remove the new temporary directory created by this function.
      if (resolve(dirname(directory)) !== resolve(tmpdir()) || !basename(directory).startsWith('c1-learning-test-')) {
        throw new Error('Refusing to remove a path outside the test temporary directory.')
      }
      await rm(directory, { recursive: true, force: true })
    },
  }
}

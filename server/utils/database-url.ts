import { resolve } from 'node:path'

// CLI and server must resolve a relative SQLite path to the same file.
export function getDatabaseUrl() {
  const url = process.env.DATABASE_URL || 'file:./prisma/dev.db'
  if (!url.startsWith('file:')) {
    throw new Error('DATABASE_URL must be a local SQLite file: URL.')
  }
  return `file:${resolve(url.slice(5)).replaceAll('\\', '/')}`
}

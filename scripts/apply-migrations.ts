import { execFileSync } from 'node:child_process'
import { mkdir, open } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

export async function applyMigrations(url: string) {
  if (!url.startsWith('file:')) throw new Error('Expected a local SQLite file URL.')
  const filename = resolve(url.slice(5))
  await mkdir(dirname(filename), { recursive: true })
  // Prisma's Windows engine needs the file to exist on the first migration.
  // Append mode creates a missing file without truncating an existing DB.
  const file = await open(filename, 'a')
  await file.close()
  execFileSync(process.execPath, [resolve('node_modules/prisma/build/index.js'), 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
    windowsHide: true,
  })
}
